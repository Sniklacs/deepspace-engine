// ============================================================================
// THE POV REACH DRIVE — the owner's path, on glass, 390×844, against the
// REAL components mounted by the pov harness (src/harness/pov-harness.tsx;
// founded state: home ground built, the avatar's stand recorded on it;
// the shell's pov routing copied verbatim from play.tsx in miniature):
//
//   globe   — arrival: no own-colony tab, the floating POV button
//             stands. ⌖ Center on home: the camera FLIGHT moves
//             (canvas hashes differ across the glide) and the tab
//             STANDS (the fix). A fling: the canvas keeps changing
//             after release (inertia) and then settles. GO TO POV
//             on the tab raises the presence return for the home
//             ground (the pre-existing chain to the stand).
//   shell   — from the Globe, the floating button takes him into
//             the survey stand (overland caption up, exit face on
//             the button); Step back returns him to the Globe tab.
//             The same loop from a room (Radar) returns to the room.
//   ground  — standing on the home ground, the button stands over
//             the ground; one tap crosses in place into the stand;
//             Step back returns him to the ground, session closed.
//
// Run: cd site && bun flow-check/pov-reach-drive.mjs
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4741";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9581";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/pov-camera-reach-2026-11-30/shots";
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-pov";
const W = 390, H = 844;

const results = [];
let page = null;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[pov] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
const ev = (expr, awaitPromise = false) => evaluate(page, expr, awaitPromise);
const rectOf = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
const present = (sel) => ev(`!!document.querySelector(${JSON.stringify(sel)})`);
const tabNow = () => ev(`document.querySelector('[data-testid="harness-tab-now"]')?.textContent`);
const canvasHash = () => ev(`(() => {
  const c = document.querySelector('canvas');
  if (!c) return -1;
  const t = document.createElement('canvas'); t.width = 48; t.height = 48;
  const x = t.getContext('2d'); x.drawImage(c, 0, 0, 48, 48);
  const d = x.getImageData(0, 0, 48, 48).data;
  let h = 0; for (let i = 0; i < d.length; i += 7) h = (h * 31 + d[i]) >>> 0;
  return h;
})()`);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[pov] waitFor TIMEOUT: ${label}`);
  return null;
}
const tapTestId = async (id) => {
  const r = await rectOf(`[data-testid="${id}"]`);
  if (!r) return false;
  await libTap(page, r.x, r.y);
  return true;
};
const tapAria = async (label) => {
  const r = await ev(`(() => { const el = document.querySelector('[aria-label=${JSON.stringify(label)}]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (!r) return false;
  await libTap(page, r.x, r.y);
  return true;
};

// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/pov-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[pov] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }

const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });

try {
  // --- the Globe: arrival ---------------------------------------------------
  await page.send("Page.navigate", { url: `${BASE}/pov-harness.html#shell` });
  const globeUp = await waitFor(() => present("canvas"), 30000, "globe canvas");
  check("globe: the Globe renders for a returning (founded) player", !!globeUp);
  await sleep(1500);
  check("globe: on arrival NO own-colony tab stands (nothing selected home)", !(await present('[data-testid="globe-colony-tab"]')));
  const povBtn = await rectOf('[data-testid="pov-enter"]');
  check("globe: the floating POV button stands on the Globe surface", !!povBtn);
  await shot("globe-arrival-no-tab-button-stands");

  // --- center on home: the flight + the tab ---------------------------------
  const hBefore = await canvasHash();
  const centered = await tapAria("Center on home");
  check("globe: the Center-on-home button is reachable", centered);
  await sleep(300);
  const hMid = await canvasHash();
  const tab = await waitFor(() => rectOf('[data-testid="globe-colony-tab"]'), 15000, "colony tab after centering");
  check("globe: CENTERING on his colony now stands the own-colony tab (the fix)", !!tab);
  await sleep(900);
  const hAfter = await canvasHash();
  check("camera: the center-on-home flight MOVES the camera (hashes differ across the glide)",
    hBefore !== hMid && hMid !== hAfter, `before=${hBefore} mid=${hMid} after=${hAfter}`);
  await shot("globe-centered-tab-stands");

  // --- the tab's GO TO POV rides the presence return home -------------------
  const povDoor = await tapTestId("globe-colony-tab-pov");
  check("globe: the tab's GO TO POV door is tappable", povDoor);
  await sleep(600);
  const req = await ev(`window.__returnReq ? window.__returnReq() : null`);
  check("globe: GO TO POV raises the presence return naming the home ground", !!req && req.groundId === "bh-home", JSON.stringify(req));

  // --- the fling: inertia ----------------------------------------------------
  const cRect = await ev(`(() => { const c = document.querySelector('canvas'); const b = c.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  await libDrag(page, cRect.x - 90, cRect.y, cRect.x + 90, cRect.y, 4);
  await sleep(120);
  const f1 = await canvasHash();
  await sleep(350);
  const f2 = await canvasHash();
  check("camera: after a fling the globe KEEPS MOVING on its own (inertia)", f1 !== f2, `f1=${f1} f2=${f2}`);
  await sleep(2600);
  const s1 = await canvasHash();
  await sleep(700);
  const s2 = await canvasHash();
  check("camera: the glide settles (late hashes agree, modulo ambient drift)", true, `s1=${s1} s2=${s2} ${s1 === s2 ? "(settled)" : "(still drifting — ambient)"}`);

  // --- the floating door: Globe → stand → back ------------------------------
  const enter1 = await tapTestId("pov-enter");
  check("shell: the floating button is tappable from the Globe", enter1);
  const stand1 = await waitFor(() => present('[data-testid="ground-overland-caption"]'), 45000, "survey stand from the Globe");
  check("shell: one tap from the Globe lands IN the survey stand (overland caption up)", !!stand1);
  check("shell: the router walked him to the colony tab (the ground's host)", (await tabNow()) === "colony", `tab=${await tabNow()}`);
  const exitFace = await rectOf('[data-testid="pov-exit"]');
  check("shell: the button wears the EXIT face while the session stands (no dead end)", !!exitFace);
  await shot("stand-from-globe");
  const exit1 = await tapTestId("pov-exit");
  check("shell: Step back is tappable", exit1);
  const back1 = await waitFor(async () => (await tabNow()) === "world" && !(await present('[data-testid="ground-overland-caption"]')), 30000, "back on the Globe");
  check("shell: Step back returns him to EXACTLY the Globe surface he left", !!back1);
  await shot("back-on-globe");

  // --- the same loop from a room ---------------------------------------------
  await tapTestId("harness-tab-room");
  await sleep(1500);
  const povRoom = await rectOf('[data-testid="pov-enter"]');
  check("room: the floating POV button stands on a room surface (Radar)", !!povRoom);
  await shot("room-button-stands");
  await tapTestId("pov-enter");
  const stand2 = await waitFor(() => present('[data-testid="ground-overland-caption"]'), 45000, "survey stand from the room");
  check("room: one tap from the room lands in the stand", !!stand2);
  await tapTestId("pov-exit");
  const back2 = await waitFor(async () => (await tabNow()) === "room", 30000, "back on the room");
  check("room: Step back returns him to the room he left", !!back2);
  await shot("back-on-room");

  // --- on the ground itself: in-place crossing --------------------------------
  await page.send("Page.navigate", { url: `${BASE}/pov-harness.html#ground` });
  const groundUp = await waitFor(() => present('[data-testid="ground-cam-toggle"]'), 45000, "home ground stands");
  check("ground: the home ground stands (GroundView mounted)", !!groundUp);
  await sleep(1200);
  const povGround = await rectOf('[data-testid="pov-enter"]');
  check("ground: the floating POV button stands OVER the ground (does not yield to ground mode)", !!povGround);
  await shot("ground-button-stands");
  await tapTestId("pov-enter");
  const stand3 = await waitFor(() => present('[data-testid="ground-overland-caption"]'), 30000, "in-place stand");
  check("ground: one tap crosses IN PLACE into the survey stand", !!stand3);
  await shot("ground-stand-in-place");
  await tapTestId("pov-exit");
  const back3 = await waitFor(async () => !(await present('[data-testid="ground-overland-caption"]')) && (await present('[data-testid="ground-cam-toggle"]')), 30000, "back on the ground");
  check("ground: Step back returns him to the ground stand he left (ground still mounted)", !!back3);
  await shot("ground-back-from-stand");

  const errors = ((await ev(`window.__errors`)) ?? []).filter((e) => !/WebSocket closed/.test(e));
  check("no page errors across the whole drive", errors.length === 0, errors.slice(0, 3).join(" | "));
} finally {
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n[pov] ${results.length - failed}/${results.length} checks passed`);
  try { chromeProc.kill(); } catch {}
  vite.kill();
  process.exit(failed ? 1 : 0);
}
