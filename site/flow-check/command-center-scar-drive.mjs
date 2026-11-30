// ===========================================================================
// COMMAND CENTER SCAR DRIVE — the null hunt + the surfaced error, on
// glass, 412×915, against the REAL CommandCenterRoom mounted by the dev
// harness (src/harness/command-center-harness.tsx; state built by
// newGame+advance — the server read path itself — with the convicted
// scar family injected per mode):
//
//   healthy     — the room stands; the derivation's labels are clean.
//   scar-names  — a known colony whose ownerName is null: the label the
//                 derivation builds must NOT print a raw null.
//   scar-raw    — null entries + a raid with attackerNames null,
//                 injected RAW after the read path: the room must
//                 stand anyway (the derivation's own second wall) —
//                 no throw, no ejection, no raw nulls in any label.
//   scar-healed — the same scars injected BEFORE advance(): the read
//                 path's ensure must heal them at the source, so the
//                 labels come out clean and the room stands.
//
// Run: cd site && bun flow-check/command-center-scar-drive.mjs
// ===========================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4741";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9581";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-command-center-scar/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-command-center";
const W = 412, H = 915;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[cc-scar] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
let page = null;
const ev = (expr, awaitPromise = false) => evaluate(page, expr, awaitPromise);
async function shot(name) {
  const p = `${SHOTS}${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
async function goto(mode) {
  await page.send("Page.navigate", { url: `${BASE}/command-center-harness.html?mode=${mode}` });
  await sleep(900);
}
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[cc-scar] waitFor TIMEOUT: ${label}`);
  return null;
}
const rootChildren = () => ev(`document.getElementById('root')?.children.length ?? -1`);
const pageErrors = async () => ((await ev(`window.__errors`)) ?? []).filter((e) => !/WebSocket closed/.test(e));
const markers = () => ev(`window.__markers`);
const markersError = () => ev(`window.__markersError`);
const badLabels = (ms) => (ms ?? []).filter((m) => /\bnull\b|\bundefined\b|NaN/.test(`${m.label} ${m.sublabel}`));

// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/command-center-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[cc-scar] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }

const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });

try {
  // --- healthy: the room stands, labels clean --------------------------------
  await goto("healthy");
  const shell = await waitFor(() => ev(`!!document.querySelector('[data-testid="room-stage-command-center"]')`), 30000, "room shell stands");
  check("healthy: the room stands", !!shell);
  const hErr = await markersError();
  check("healthy: the derivation runs clean", !hErr, String(hErr ?? ""));
  const hBad = badLabels(await markers());
  check("healthy: no raw null/undefined/NaN in any marker label", hBad.length === 0, JSON.stringify(hBad));
  check("healthy: zero page errors", (await pageErrors()).length === 0, JSON.stringify(await pageErrors()));
  await shot("01-healthy-room");

  // --- scar-names: the literal-null printer ----------------------------------
  await goto("scar-names");
  await waitFor(() => ev(`window.__harnessReady === true`), 30000, "harness ready (names)");
  const nErr = await markersError();
  check("scar-names: the derivation still runs (this scar cannot throw)", !nErr, String(nErr ?? ""));
  const nBad = badLabels(await markers());
  check("scar-names: no label prints a raw null for the nameless colony", nBad.length === 0, JSON.stringify(nBad));
  const nRoom = await waitFor(() => ev(`!!document.querySelector('[data-testid="room-stage-command-center"]')`), 15000, "room stands (names)");
  check("scar-names: the room stands", !!nRoom);
  await shot("02-scar-names-room");

  // --- scar-raw: the throw family, injected past the read path ---------------
  await goto("scar-raw");
  await waitFor(() => ev(`window.__harnessReady === true`), 30000, "harness ready (raw)");
  const rErr = await markersError();
  check("scar-raw: the derivation does not throw on raw scarred records", !rErr, String(rErr ?? ""));
  const rBad = badLabels(await markers());
  check("scar-raw: no raw nulls in labels", rBad.length === 0, JSON.stringify(rBad));
  const rKids = await waitFor(async () => { const k = await rootChildren(); return k > 0 ? k : null; }, 15000, "root stands (raw)");
  check("scar-raw: the room stands — #root never empties (no ejection)", !!rKids, `root children=${rKids}`);
  await shot("03-scar-raw-room");

  // --- scar-healed: the ensure heals at the source ---------------------------
  await goto("scar-healed");
  await waitFor(() => ev(`window.__harnessReady === true`), 30000, "harness ready (healed)");
  const sErr = await markersError();
  const sMarkers = await markers();
  check("scar-healed: after advance() the derivation runs clean — the ensure healed the records", !sErr && Array.isArray(sMarkers), `err=${String(sErr ?? "")} markers=${Array.isArray(sMarkers) ? sMarkers.length : String(sMarkers)}`);
  const sBad = badLabels(await markers());
  check("scar-healed: no raw nulls in labels after the heal", sBad.length === 0, JSON.stringify(sBad));
  const sKids = await waitFor(async () => { const k = await rootChildren(); return k > 0 ? k : null; }, 15000, "root stands (healed)");
  check("scar-healed: the room stands", !!sKids, `root children=${sKids}`);
  await shot("04-scar-healed-room");
} finally {
  const fails = results.filter((r) => !r.ok).length;
  console.log(`[cc-scar] ${results.length - fails}/${results.length} legs passed`);
  try { await browser.close(); } catch {}
  try { chromeProc.kill(); } catch {}
  vite.kill();
  process.exit(fails ? 1 : 0);
}
