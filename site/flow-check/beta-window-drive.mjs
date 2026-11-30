// ============================================================================
// BETA WINDOW — DRIVE. Owner ruling Nov 18 2026: the BETA — SIGN UP door
// becomes a FLOATING window standing on ALL landing scenes — language
// chooser, splash (TAP TO ENTER), intro film — plus the star map where it
// already lives, "so they see it and they don't have to back up to get it."
// Amendments the same day: (1) THE SIGN-UP STICKS — a successful signup is
// remembered on the device and the window's resting state on any return
// visit is the on-the-list view with the email(s) showing; (2) NEVER
// LOCKED — the list state carries a "Sign up another email" door, and a
// second signup joins the list.
//
// Legs (fresh profile, phone 390×844, real taps, 0 JS exceptions):
//   1 GATE    door stands + is hittable, CONTINUE clear of it; one tap →
//             panel; Hide → chooser intact; CONTINUE still works.
//   2 SPLASH  door stands, TAP TO ENTER clear of it; one tap → panel;
//             Hide → splash intact; TAP TO ENTER still works.
//   3 FILM    door stands, Skip clear of it; tapping the door does NOT
//             skip the film; one tap → panel; Hide → film intact;
//             SKIP INTRO still works.
//   4 MAP     the pre-existing star-map bar still opens the panel.
//   5 STICKS  submit email A → done state lists A + device memory holds
//             A; reload → the window on the splash AND the map opens on
//             the list state (no blank form), another-door standing.
//   6 ANOTHER from the list state, sign up email B → both listed;
//             reload → both still listed, door still standing.
//   7 FRESH   a brand-new profile gets the blank form, no list state.
//
// Run: cd site && FLOW_CDP_PORT=9767 FLOW_BIND_IP=127.0.0.137 \
//        bun flow-check/beta-window-drive.mjs
//
// Backend seam (disclosed): /api/beta-signup is a HOST route, so the
// dist server 404s it; the drive's chain runs it through
// beta-window-shim.mjs — the real handler on its in-memory store seam,
// the same seam the unit tests use. The panel's submit path itself is
// unchanged by this build and stands proven in production.
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = process.env.FLOW_SHOTS || "/home/hatch/workspace/goals/deepspace-engine-game-code/hidden_files/beta-window-shots";
const PROFILE_A = "/home/hatch/workspace/goals/deepspace-engine-game-code/hidden_files/beta-window-drive/profile-a";
const PROFILE_FRESH = "/home/hatch/workspace/goals/deepspace-engine-game-code/hidden_files/beta-window-drive/profile-fresh";
const PORT = Number(process.env.FLOW_PORT || 4737);
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world.", DEBUG_WORLD: "true" };
const W = 390, H = 844;
const EMAIL_A = "drive-a@example.com";
const EMAIL_B = "drive-b@example.com";

const exceptions = [];
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[beta-window] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}

// ---------- server lifecycle ----------
// Chain: browser → TLS front → beta-window-shim → serve-dist. The shim
// exists because /api/beta-signup is a HOST route (vercel-entry /
// serve.ts / vite middleware), not an app-bundle route — the dist
// server 404s it. The shim runs the real handler through its store
// seam (see beta-window-shim.mjs); everything else passes through.
const SHIM_PORT = PORT + 1;
let serverProc = null, tlsProc = null, shimProc = null;
async function startServer() {
  serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/`); up = r.status < 500; } catch { await sleep(1000); } }
  if (!up) throw new Error("dist server never came up");
  shimProc = spawn("bun", ["flow-check/beta-window-shim.mjs", String(SHIM_PORT), String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env } });
  shimProc.stderr.on("data", (d) => process.stderr.write(d));
  let shimUp = false;
  for (let i = 0; i < 30 && !shimUp; i++) { try { const r = await fetch(`http://127.0.0.1:${SHIM_PORT}/`); shimUp = r.status < 500; } catch { await sleep(500); } }
  if (!shimUp) throw new Error("beta-window shim never came up");
  tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(SHIM_PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.137" } });
  tlsProc.stderr.on("data", (d) => process.stderr.write(d));
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.137"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) throw new Error("TLS front never came up");
}
async function stopServer() {
  for (const p of [tlsProc, shimProc, serverProc]) { try { p?.kill("SIGKILL"); } catch {} }
  tlsProc = shimProc = serverProc = null;
  await sleep(800);
}

// ---------- page helpers ----------
let page = null;
async function probe(testid) {
  // Every element carrying the testid, with geometry + hit-test truth.
  return evaluate(page, `(() => {
    const els = [...document.querySelectorAll('[data-testid="${testid}"]')];
    return els.map((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      const hittable = !!hit && (hit === el || el.contains(hit) || hit.contains(el));
      const visible = r.width > 0 && r.height > 0 && cy >= 0 && cy <= innerHeight;
      return { x: cx, y: cy, top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height, hittable, visible };
    });
  })()`);
}
async function hittable(testid) {
  const all = await probe(testid);
  return all.find((c) => c.visible && c.hittable) || null;
}
async function tapTestid(testid, label) {
  const c = await hittable(testid);
  if (!c) throw new Error(`no hittable element for ${label || testid}`);
  await tap(page, c.x, c.y);
  await sleep(350);
  return c;
}
async function waitFor(fn, label, tries = 40, gap = 500) {
  for (let i = 0; i < tries; i++) {
    const v = await fn();
    if (v) return v;
    await sleep(gap);
  }
  throw new Error(`timed out waiting for ${label}`);
}
async function rectsOverlap(testidA, testidB) {
  const a = await hittable(testidA);
  const b = await hittable(testidB);
  if (!a || !b) return null;
  return !(a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left);
}
async function skipButton() {
  return evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Skip intro');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return { x: cx, y: cy, top: r.top, bottom: r.bottom, left: r.left, right: r.right, hittable: !!hit && (hit === b || b.contains(hit)) };
  })()`);
}
async function panelOpen() {
  const p = await probe("beta-signup-panel");
  return p.some((c) => c.visible);
}
// The star map is reached when Skip is gone and the done-phase beta
// mount stands in EITHER state. (CDP touch quirk: the tap that presses
// Skip unmounts the film mid-gesture, and the synthetic click can land
// on the freshly mounted star-map bar — opening the panel. A real
// browser targets the click at the common ancestor instead. The drive
// therefore accepts either state and normalizes with ensureBar().)
async function starMapReached() {
  if (await skipButton()) return false;
  return !!((await hittable("beta-signup-show")) || (await panelOpen()));
}
async function ensureBar() {
  if (await panelOpen()) {
    await tapTestid("beta-signup-hide", "panel hide (normalize)");
    await sleep(300);
  }
}
async function setEmail(value) {
  return evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="beta-signup-email"]');
    if (!el) return false;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return el.value === ${JSON.stringify(value)};
  })()`);
}
async function rememberedText() {
  return evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="beta-signup-remembered"]');
    return el ? el.textContent : null;
  })()`);
}
async function deviceMemory() {
  return evaluate(page, `localStorage.getItem('dse.beta-signups.v1')`);
}

// ---------- browser lifecycle ----------
let chrome = null, browser = null;
async function startBrowser(profile) {
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  chrome = await launchChrome(profile, { worldHost: WORLD_HOST });
  browser = await CDP.connect(chrome.wsUrl);
  browser.on((msg) => {
    if (msg.method === "Runtime.exceptionThrown" && page && msg.sessionId === page.sessionId) {
      exceptions.push(msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || "unknown");
    }
  });
  page = await attachPage(browser, "about:blank");
  await emulate(page, { width: W, height: H });
  await page.send("Page.navigate", { url: `${BASE}/` });
}
async function stopBrowser() {
  try { chrome?.proc.kill("SIGKILL"); } catch {}
  chrome = browser = page = null;
  await sleep(600);
}

// ---------- the drive ----------
await mkdir(SHOTS, { recursive: true });
await startServer();
try {
  await startBrowser(PROFILE_A);

  // ===== LEG 1 — the language chooser =====
  await waitFor(async () => (await probe("language-gate")).some((c) => c.visible), "language gate");
  const gateDoor = await hittable("beta-signup-show");
  check("1.1 beta door stands on the language chooser, hittable", !!gateDoor);
  check("1.2 beta bar does not cover CONTINUE", (await rectsOverlap("beta-signup-show", "lang-continue")) === false);
  await tapTestid("beta-signup-show", "gate beta door");
  await waitFor(panelOpen, "panel on the gate");
  check("1.3 one tap on the gate door opens the sign-up panel in place", true);
  await screenshot(page, path.join(SHOTS, "01-gate-panel.png"));
  await tapTestid("beta-signup-hide", "panel hide");
  await sleep(300);
  check("1.4 Hide returns to the chooser, gate still standing", !(await panelOpen()) && (await probe("language-gate")).some((c) => c.visible));
  await tapTestid("lang-continue", "CONTINUE");
  await waitFor(async () => (await probe("landing-enter")).some((c) => c.visible), "splash after CONTINUE");
  check("1.5 CONTINUE works with the door standing — splash reached", true);

  // ===== LEG 2 — the splash =====
  const splashDoor = await hittable("beta-signup-show");
  check("2.1 beta door stands on the splash, hittable", !!splashDoor);
  check("2.2 beta bar does not cover TAP TO ENTER", (await rectsOverlap("beta-signup-show", "landing-enter")) === false);
  await tapTestid("beta-signup-show", "splash beta door");
  await waitFor(panelOpen, "panel on the splash");
  check("2.3 one tap on the splash door opens the panel in place", true);
  await screenshot(page, path.join(SHOTS, "02-splash-panel.png"));
  await tapTestid("beta-signup-hide", "panel hide");
  await sleep(300);
  check("2.4 Hide returns to the splash, TAP TO ENTER still standing", !(await panelOpen()) && (await probe("landing-enter")).some((c) => c.visible));
  await tapTestid("landing-enter", "TAP TO ENTER");
  await waitFor(async () => !!(await skipButton()), "intro film (Skip intro)");
  check("2.5 TAP TO ENTER works with the door standing — film reached", true);

  // ===== LEG 3 — the intro film =====
  const filmDoor = await hittable("beta-signup-show");
  const skip = await skipButton();
  check("3.1 beta door stands on the intro film, hittable", !!filmDoor);
  check("3.2 beta bar does not cover SKIP INTRO", !!skip && !!filmDoor && (filmDoor.bottom <= skip.top || skip.bottom <= filmDoor.top));
  await tapTestid("beta-signup-show", "film beta door");
  await sleep(400);
  const filmAfterDoorTap = await skipButton();
  check("3.3 tapping the door does NOT skip the film", !!filmAfterDoorTap && (await panelOpen()));
  await waitFor(panelOpen, "panel on the film");
  check("3.4 one tap on the film door opens the panel in place", true);
  await screenshot(page, path.join(SHOTS, "03-film-panel.png"));
  await tapTestid("beta-signup-hide", "panel hide");
  await sleep(300);
  check("3.5 Hide returns to the film, still standing", !(await panelOpen()) && !!(await skipButton()));
  const skipNow = await skipButton();
  await tap(page, skipNow.x, skipNow.y);
  await waitFor(starMapReached, "star map after Skip");
  check("3.6 SKIP INTRO works with the door standing — star map reached", true);
  await ensureBar();

  // ===== LEG 4 — the star map (existing path, regression) =====
  await tapTestid("beta-signup-show", "star map beta bar");
  await waitFor(panelOpen, "panel on the star map");
  check("4.1 star-map bar still opens the panel (no regression)", true);
  await screenshot(page, path.join(SHOTS, "04-map-panel.png"));

  // ===== LEG 5 — the sign-up sticks =====
  check("5.1 fresh profile starts on a blank form", await evaluate(page, `!!document.querySelector('[data-testid="beta-signup-email"]') && !document.querySelector('[data-testid="beta-signup-done"]')`));
  await setEmail(EMAIL_A);
  await tapTestid("beta-signup-submit", "SIGN UP");
  await waitFor(async () => !!(await rememberedText()), "done state listing email A");
  check("5.2 submit lands: done state lists email A", (await rememberedText()).includes(EMAIL_A));
  check("5.3 device memory holds email A", ((await deviceMemory()) || "").includes(EMAIL_A));
  await screenshot(page, path.join(SHOTS, "05-stuck-a.png"));
  await page.send("Page.reload");
  await waitFor(async () => (await probe("landing-enter")).some((c) => c.visible), "splash on return visit");
  await tapTestid("beta-signup-show", "return-visit splash door");
  await waitFor(async () => !!(await rememberedText()), "list state on return splash");
  const retText = await rememberedText();
  check("5.4 return visit: window opens on the list state with A — no blank form",
    retText.includes(EMAIL_A) && (await evaluate(page, `!document.querySelector('[data-testid="beta-signup-email"]')`)));
  check("5.5 the another-email door stands on the return state", !!(await hittable("beta-signup-another")));
  await tapTestid("beta-signup-hide", "panel hide");
  await tapTestid("landing-enter", "TAP TO ENTER (return)");
  await waitFor(async () => !!(await skipButton()), "film on return visit");
  const sk2 = await skipButton();
  await tap(page, sk2.x, sk2.y);
  await waitFor(starMapReached, "star map on return visit");
  await ensureBar();
  await tapTestid("beta-signup-show", "return-visit map bar");
  await waitFor(async () => !!(await rememberedText()), "list state on return map");
  check("5.6 return visit: the map window also opens on the list state", (await rememberedText()).includes(EMAIL_A));

  // ===== LEG 6 — never locked: sign up another =====
  await tapTestid("beta-signup-another", "sign up another email");
  await waitFor(async () => evaluate(page, `!!document.querySelector('[data-testid="beta-signup-email"]')`), "fresh form for email B");
  const blankB = await evaluate(page, `document.querySelector('[data-testid="beta-signup-email"]').value === ''`);
  check("6.1 the another-door opens a fresh blank form", blankB === true);
  await setEmail(EMAIL_B);
  await tapTestid("beta-signup-submit", "SIGN UP (B)");
  await waitFor(async () => { const tx = await rememberedText(); return tx && tx.includes(EMAIL_B); }, "done state listing email B");
  const bothText = await rememberedText();
  check("6.2 second signup joins the list — A and B both show", bothText.includes(EMAIL_A) && bothText.includes(EMAIL_B));
  check("6.3 device memory holds both", ((await deviceMemory()) || "").includes(EMAIL_A) && ((await deviceMemory()) || "").includes(EMAIL_B));
  await screenshot(page, path.join(SHOTS, "06-stuck-ab.png"));
  await page.send("Page.reload");
  await waitFor(async () => (await probe("landing-enter")).some((c) => c.visible), "splash on second return");
  await tapTestid("beta-signup-show", "second-return splash door");
  await waitFor(async () => !!(await rememberedText()), "list state on second return");
  const bothRet = await rememberedText();
  check("6.4 second return: both emails listed, another-door still standing",
    bothRet.includes(EMAIL_A) && bothRet.includes(EMAIL_B) && !!(await hittable("beta-signup-another")));
  await stopBrowser();

  // ===== LEG 7 — a fresh profile gets the blank form =====
  await startBrowser(PROFILE_FRESH);
  await waitFor(async () => (await probe("language-gate")).some((c) => c.visible), "language gate (fresh)");
  await tapTestid("beta-signup-show", "fresh gate door");
  await waitFor(panelOpen, "panel (fresh)");
  check("7.1 fresh profile: blank form, no remembered list",
    await evaluate(page, `!!document.querySelector('[data-testid="beta-signup-email"]') && !document.querySelector('[data-testid="beta-signup-remembered"]') && !document.querySelector('[data-testid="beta-signup-done"]')`));
  await screenshot(page, path.join(SHOTS, "07-fresh-form.png"));
  await stopBrowser();
} finally {
  await stopBrowser().catch(() => {});
  await stopServer().catch(() => {});
}

check("0 JS exceptions across the whole drive", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
const failed = results.filter((r) => !r.ok);
console.log(`\n[beta-window] ${results.length - failed.length}/${results.length} PASS · exceptions=${exceptions.length}`);
process.exit(failed.length ? 1 : 0);
