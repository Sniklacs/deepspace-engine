// ============================================================================
// VEHICLE LOADOUT DRIVE — the owner's fitting story, driven (Nov 6 2026).
//
// At 390×844 against the capture harness (REAL wheel, REAL fitting
// window through the real WindowHost, REAL Loadout page; the model
// verbs run unmodified against a fresh engine.newGame colony):
//
//   1 · the Loadout page's machine desk stands, painted art loaded
//   2 · tap the buggy → the ROUND WHEEL → KEEPER spoke → the window
//       opens on the keeper: rack MISSING its mechanics pack; attend
//       asks once, asks twice, then the keeper DRAWS from stores
//   3 · RACK spoke path: load the thunder pack aboard
//   4 · GUN tab: an unracked trebuchet REFUSES with its NEED/HAVE/
//       SHORT ledger in place; the racked thunder FITS
//   5 · PRESETS: save "Proof", strip to the factory gun, apply —
//       the thunder is back (base path through the window is the
//       same verb the desk posts)
//   6 · the ship: PILOT spoke → seat the seasoned hero → the pilot
//       line the flight model reads shows his multipliers (L3)
//   7 · the desk door itself posts a real fit (hazmat aboard)
//
// Run: cd site && bun flow-check/vehicle-loadout-drive.mjs
// (build first: bunx vite build --config flow-check/vehicle-capture.vite.config.mjs)
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/vehicle-loadout-drive-2026-11-06/";
const HOST = "127.0.0.3";
const PORT = 4757;
const LOCAL = `http://${HOST}:${PORT}`;
const PROFILE = "/home/hatch/workspace/.flow-profile-vehicle-loadout";
const W = 390, H = 844;

import { appendFileSync } from "node:fs";
const PROGRESS = "/tmp/vl-drive-progress.log";
function progress(line) {
  try { appendFileSync(PROGRESS, line + "\n"); } catch { /* log is a courtesy */ }
  console.log(line);
}
// Watchdog: never hang a crew slot — dump and die inside 6 minutes.
setTimeout(() => { progress("WATCHDOG: drive exceeded 6 minutes — aborting"); process.exit(3); }, 360000).unref();

const results = [];
const exceptions = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  progress(`[${ok ? "PASS" : "FAIL"}] ${name}${detail ? ` — ${detail}` : ""}`);
}
async function shot(page, name) {
  await screenshot(page, `${SHOTS}${name}.png`).catch((e) => console.log(`[shot] ${name} failed: ${e.message}`));
}
/** Tap the center of the first element matching a scoped selector.
 *  The window body scrolls SMOOTHLY: a rect read too early describes
 *  where the element is leaving, not where it lands. Wait for the
 *  rect to hold still across two reads before tapping. */
async function tapSel(page, selector, scope = "document") {
  const rootExpr = scope === "frame" ? `document.querySelector('.win-frame[data-kind="vehicle-fit"]')` : scope === "desk" ? `document.querySelector('[data-testid="vehicle-desk"]')` : "document";
  const readRect = () => evaluate(page, `(() => {
    const root = ${rootExpr};
    const el = root && root.querySelector('${selector}');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  await evaluate(page, `(() => {
    const root = ${rootExpr};
    const el = root && root.querySelector('${selector}');
    if (el) el.scrollIntoView({ block: "center" });
    return !!el;
  })()`);
  let prev = null;
  for (let i = 0; i < 10; i++) {
    await sleep(160);
    const rect = await readRect();
    if (!rect) { progress(`  (tap missed: ${selector} in ${scope})`); return false; }
    if (prev && Math.abs(rect.x - prev.x) <= 2 && Math.abs(rect.y - prev.y) <= 2) {
      await libTap(page, Math.round(rect.x), Math.round(rect.y));
      return true;
    }
    prev = rect;
  }
  progress(`  (tap unstable: ${selector} in ${scope})`);
  if (prev) await libTap(page, Math.round(prev.x), Math.round(prev.y));
  return true;
}
const fitSeq = (page) => evaluate(page, `window.__fitSeq || 0`);
const frameText = (page) => evaluate(page, `document.querySelector('.win-frame[data-kind="vehicle-fit"]')?.innerText || ""`);
const lastFit = (page) => evaluate(page, `window.__lastFit || null`);
const lastKeeper = (page) => evaluate(page, `window.__lastKeeper || null`);

await mkdir(SHOTS, { recursive: true });
const server = spawn("bun", ["flow-check/vehicle-capture-serve.mjs"], {
  cwd: SITE_DIR,
  env: { ...process.env, SITE: SITE_DIR.replace(/\/$/, ""), CAP_DIST: `${SITE_DIR}flow-check/.cap-dist-vehicle`, VITE_HOST: HOST, VITE_PORT: String(PORT) },
  stdio: "pipe",
});
let browser;
try {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(LOCAL); if (r.ok) break; } catch { /* not up yet */ }
    await sleep(500);
  }
  const { proc, wsUrl } = await launchChrome(PROFILE, {});
  process.on("exit", () => { try { proc.kill("SIGKILL"); } catch { /* gone */ } });
  browser = await CDP.connect(wsUrl);
  const page = await attachPage(browser, LOCAL);
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      const text = (d.exception?.description || d.text || "exception").slice(0, 400);
      exceptions.push(text);
      progress("  PAGE EXC: " + text.replace(/\n/g, " ⏎ "));
    }
  });
  await emulate(page, { width: W, height: H });
  await sleep(2500);

  // -- 1 · the desk stands, art painted --------------------------------------
  const desk = await evaluate(page, `(() => {
    const d = document.querySelector('[data-testid="vehicle-desk"]');
    const imgs = d ? [...d.querySelectorAll("img")] : [];
    return { present: !!d, artLoaded: imgs.filter((i) => i.naturalWidth > 0).length, imgCount: imgs.length };
  })()`);
  check("Loadout page machine desk stands", desk.present);
  check("desk vehicle art is painted (real images loaded)", desk.imgCount >= 2 && desk.artLoaded >= 2, `${desk.artLoaded}/${desk.imgCount}`);
  await shot(page, "01-desk");

  // -- 2 · wheel → crew (seat the keeper-driver) → keeper: ask, ask, draw ----
  await tapSel(page, '[data-testid="open-wheel-buggy"]');
  await sleep(500);
  check("round wheel opens at the buggy", await evaluate(page, `!!document.querySelector('[data-testid="vehicle-wheel-buggy"]')`));
  await shot(page, "02-wheel");
  await tapSel(page, '[data-testid="vehicle-wheel-crew"]');
  await sleep(700);
  // NOTE: the window system's first-run drag hint overlays the header
  // on a fresh profile. An earlier run dismissed it via .click() and
  // the body's lower taps then stopped landing — the dismissal is
  // left OUT of this drive (the hint is the window system's own
  // surface, and the drive must not fight it). Set VL_DISMISS_HINT=1
  // to reproduce the interference.
  const roster0 = await evaluate(page, `window.__roster || []`);
  check("roster known to the harness", roster0.length >= 2, JSON.stringify(roster0));
  await tapSel(page, `[data-testid="vehicle-seat-${roster0[0]?.id}"]`, "frame");
  await sleep(500);
  const f0 = await lastFit(page);
  check("driver seats on the buggy (the keeper's post)", f0 && f0.ok === true, JSON.stringify(f0));
  await tapSel(page, '[data-testid="vehicle-tab-keeper"]', "frame");
  await sleep(400);
  const keeper0 = await frameText(page);
  check("keeper tab: rack reads MISSING its mechanics pack", /Missing|MISSING/.test(keeper0), keeper0.slice(0, 80).replace(/\n/g, " "));
  await shot(page, "03-keeper-missing");
  await tapSel(page, '[data-testid="vehicle-keeper-attend"]', "frame");
  await sleep(400);
  const k1 = await lastKeeper(page);
  check("first attend = ask 1", k1 && k1.stage === "ask" && k1.askNumber === 1, JSON.stringify(k1));
  await tapSel(page, '[data-testid="vehicle-keeper-attend"]', "frame");
  await sleep(400);
  const k2 = await lastKeeper(page);
  check("second attend = ask 2", k2 && k2.stage === "ask" && k2.askNumber === 2, JSON.stringify(k2));
  await tapSel(page, '[data-testid="vehicle-keeper-attend"]', "frame");
  await sleep(400);
  const k3 = await lastKeeper(page);
  check("third attend = the keeper DRAWS the shortfall", k3 && k3.stage === "draw" && (k3.drawn || []).some((d) => d.id === "mechkit"), JSON.stringify(k3));
  check("after the draw the rack reads RACKED", k3 && k3.readiness && k3.readiness.status === "racked", JSON.stringify(k3?.readiness));
  await shot(page, "04-keeper-drawn");

  // -- 3 · rack: load the thunder pack ---------------------------------------
  await tapSel(page, '[data-testid="vehicle-tab-rack"]', "frame");
  await sleep(400);
  const rackShown = await evaluate(page, `!!document.querySelector('.win-frame[data-kind="vehicle-fit"] [data-testid="vehicle-load-pack-thunder-turret"]')`);
  if (!rackShown) progress("  (rack section not showing after tab tap — frame head: " + (await frameText(page)).slice(0, 160).replace(/\n/g, " ") + ")");
  const seqBeforeLoad = await fitSeq(page);
  await tapSel(page, '[data-testid="vehicle-load-pack-thunder-turret"]', "frame");
  await sleep(500);
  const f1 = await lastFit(page);
  check("thunder pack loads aboard from owned stock", (await fitSeq(page)) > seqBeforeLoad && f1 && f1.ok === true && /rack/.test(f1.note || ""), JSON.stringify(f1));

  // -- 4 · gun: refusal ledger, then the fit ---------------------------------
  await tapSel(page, '[data-testid="vehicle-tab-gun"]', "frame");
  await sleep(400);
  await tapSel(page, '[data-testid="vehicle-gun-trebuchet"]', "frame");
  await sleep(400);
  const refusal = await evaluate(page, `document.querySelector('[data-testid="vehicle-fit-result"]')?.innerText || ""`);
  check("unracked trebuchet refuses WITH its ledger", /NEED/.test(refusal) && /HAVE/.test(refusal) && /SHORT/.test(refusal), refusal.slice(0, 120).replace(/\n/g, " "));
  await shot(page, "05-refusal-ledger");
  const seqBeforeFit = await fitSeq(page);
  await tapSel(page, '[data-testid="vehicle-gun-thunder-turret"]', "frame");
  await sleep(500);
  const f2 = await lastFit(page);
  check("racked thunder turret FITS", (await fitSeq(page)) > seqBeforeFit && f2 && f2.ok === true && /Thunder/.test(f2.note || ""), JSON.stringify(f2));
  // a fitted row trades its Fit button for a Fitted chip — read the
  // row's own text (name ... Fitted within the row's span)
  const thunderRow = await evaluate(page, `document.querySelector('.win-frame[data-kind="vehicle-fit"] [data-testid="vehicle-fit-buggy"]')?.innerText || ""`);
  check("the thunder row itself reads Fitted", /Thunder Turret[\s\S]{0,140}Fitted/.test(thunderRow), thunderRow.slice(0, 90).replace(/\n/g, " "));
  await shot(page, "06-gun-fitted");

  // -- 5 · presets: save, strip, apply ---------------------------------------
  await tapSel(page, '[data-testid="vehicle-tab-presets"]', "frame");
  await sleep(300);
  await evaluate(page, `(() => {
    const input = document.querySelector('.win-frame[data-kind="vehicle-fit"] [data-testid="vehicle-preset-name"]');
    input.focus();
    document.execCommand("selectAll", false, null);
    document.execCommand("insertText", false, "Proof");
  })()`);
  await tapSel(page, '[data-testid="vehicle-preset-save"]', "frame");
  await sleep(400);
  const f3 = await lastFit(page);
  check("preset saves", f3 && f3.ok === true, JSON.stringify(f3));
  await tapSel(page, '[data-testid="vehicle-tab-gun"]', "frame");
  await sleep(300);
  await tapSel(page, '[data-testid="vehicle-gun-integral"]', "frame");
  await sleep(400);
  await tapSel(page, '[data-testid="vehicle-tab-presets"]', "frame");
  await sleep(300);
  await tapSel(page, '[data-testid="vehicle-preset-apply-Proof"]', "frame");
  await sleep(400);
  const baseRefusal = await evaluate(page, `document.querySelector('[data-testid="vehicle-fit-result"]')?.innerText || ""`);
  check("in the field, the window refuses a preset swap and names base", /swap at base/.test(baseRefusal), baseRefusal.slice(0, 110).replace(/\n/g, " "));
  await shot(page, "07-preset-field-refusal");

  // -- 6 · the ship: seat the seasoned pilot ---------------------------------
  await tapSel(page, '[data-testid^="window-close-"]', "frame");
  await sleep(500);
  await tapSel(page, '[data-testid="open-wheel-ship"]');
  await sleep(500);
  await tapSel(page, '[data-testid="vehicle-wheel-crew"]');
  await sleep(700);
  const roster = await evaluate(page, `window.__roster || []`);
  const pilotId = roster[1]?.id;
  check("roster known to the harness", !!pilotId, JSON.stringify(roster));
  await tapSel(page, `[data-testid="vehicle-seat-${pilotId}"]`, "frame");
  await sleep(500);
  const f5 = await lastFit(page);
  const crewText = await frameText(page);
  check("pilot seats", f5 && f5.ok === true, JSON.stringify(f5));
  check("the seated pilot's line shows his seasoning (L3 gunnery 1.10)", /1\.10/.test(crewText), crewText.slice(0, 200).replace(/\n/g, " "));
  await shot(page, "08-ship-pilot");

  // -- 7 · the desk door posts a real fit ------------------------------------
  await tapSel(page, '[data-testid^="window-close-"]', "frame");
  await sleep(400);
  const deskBodies = await evaluate(page, `document.querySelectorAll('[data-testid="vehicle-desk"] [data-testid="vehicle-tab-rack"]').length`);
  check("desk carries both machines' fitting bodies", deskBodies === 2, `${deskBodies}`);
  // at base, the desk APPLIES the preset the window saved: the whole
  // fit swaps back in (the thunder returns to the buggy's mount).
  await evaluate(page, `document.querySelectorAll('[data-testid="vehicle-desk"] [data-testid="vehicle-tab-presets"]')[0].scrollIntoView({ block: "center" })`);
  await sleep(300);
  await evaluate(page, `document.querySelectorAll('[data-testid="vehicle-desk"] [data-testid="vehicle-tab-presets"]')[0].click()`);
  await sleep(300);
  await evaluate(page, `document.querySelector('[data-testid="vehicle-desk"] [data-testid="vehicle-preset-apply-Proof"]').click()`);
  await sleep(500);
  const f4 = await lastFit(page);
  check("at base, the desk applies the preset whole", f4 && f4.ok === true, JSON.stringify(f4));
  await evaluate(page, `document.querySelectorAll('[data-testid="vehicle-desk"] [data-testid="vehicle-tab-gun"]')[0].click()`);
  await sleep(300);
  const deskThunderRow = await evaluate(page, `document.querySelector('[data-testid="vehicle-desk"] [data-testid="vehicle-fit-buggy"]')?.innerText || ""`);
  check("after the desk apply, the thunder row reads Fitted", /Thunder Turret[\s\S]{0,140}Fitted/.test(deskThunderRow), deskThunderRow.slice(0, 90).replace(/\n/g, " "));
  await shot(page, "09-preset-applied-at-desk");
  // first desk body = the buggy: open its rack tab, load a hazmat suit
  await evaluate(page, `document.querySelectorAll('[data-testid="vehicle-desk"] [data-testid="vehicle-tab-rack"]')[0].scrollIntoView({ block: "center" })`);
  await sleep(300);
  await evaluate(page, `document.querySelectorAll('[data-testid="vehicle-desk"] [data-testid="vehicle-tab-rack"]')[0].click()`);
  await sleep(300);
  await evaluate(page, `document.querySelectorAll('[data-testid="vehicle-desk"] [data-testid="vehicle-load-resource-hazmat"]')[0].click()`);
  await sleep(500);
  const f6 = await lastFit(page);
  check("the Loadout page door posts the same verb (hazmat aboard)", f6 && f6.ok === true && /rack/.test(f6.note || ""), JSON.stringify(f6));
  await shot(page, "10-desk-door");

  const failed = results.filter((r) => !r.ok).length;
  progress(`\nVEHICLE LOADOUT DRIVE: ${results.length - failed}/${results.length} legs PASS · exceptions: ${exceptions.length}`);
  for (const e of exceptions.slice(0, 5)) progress("  EXC: " + e.slice(0, 200));
  process.exitCode = failed || exceptions.length ? 1 : 0;
  setTimeout(() => process.exit(process.exitCode ?? 0), 1500).unref();
} finally {
  try { browser?.close(); } catch { /* already gone */ }
  server.kill();
}
