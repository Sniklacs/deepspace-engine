// ============================================================================
// RACE-FIT INTERIM DRIVE — the whole pass at phone frame 412×915,
// against the REAL camp + rooms mounted by the dev harness
// (src/harness/race-fit-harness.tsx, fabricated state, recorded
// verbs). Headline: NEPHILIM — the world Hans stood in and saw
// Draconian art throughout. Control: DRACONIANS — nothing may move.
//   camp (nephilim): cradle-family ground · Nephilim portraits at
//     the Proving/Formation/Barracks doors · officer cuts UNTOUCHED
//     · tour says "the Nephilim way" · shipyard line drops "healed"
//   barracks: holding plate · cave stands the Nephilim Warden ·
//     spin him past his back arc — the front is carried around and
//     the wall says so in the portrait set's words · slate figures
//   formation: rail wears Nephilim portraits — and the Reaver, the
//     ONE portrait not on disk, lands on the GENERIC portrait,
//     exactly the tabs' treatment
//   radar: warroom plate · the watch field stands on warroom ground
//     · the post figure is a Nephilim Longeye
//   beachhead: cradle plate · apron/column/garrison figures Nephilim
//   operations: site figures Nephilim · tear grounds untouched
//   shipyard (control): the poured holding plate still stands
//   cockpits: cradle holding plates stand, rooms lit
//   draconian control: camp + barracks + formation + radar +
//     beachhead + cockpit — shared cuts, Lab paintings, NO plates
// Run: cd site && bun flow-check/race-fit-interim-drive.mjs
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4734";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9576";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-race-fit/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-racefit";
const W = 412, H = 915;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[race-fit] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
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
const textOf = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return el ? (el.textContent || "").trim() : null; })()`);
const tapTestId = async (id) => { const r = await rectOf(`[data-testid="${id}"]`); if (!r) return false; await T(r.x, r.y); return true; };
const imgSrcs = () => ev(`(() => Array.from(document.querySelectorAll("img")).map((i) => i.getAttribute("src") || ""))()`);
// The vite dev HMR socket dies through the sandbox's loopback
// forwarder on every navigation ("WebSocket closed without
// opened") — rig noise, present on legs that pass everything else;
// it is filtered BY EXACT STRING, nothing else is forgiven.
const errors = async () => (await ev(`window.__errors || []`)).filter((e) => !String(e).includes("WebSocket closed without opened"));
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[race-fit] waitFor TIMEOUT: ${label}`);
  return null;
}
async function gotoSurface(surface, race, anchorSel) {
  // vite dev module-load stalls on this box can hold a cold surface
  // for tens of seconds (field-logged by the command-center crew);
  // poll long, and reload ONCE before judging a surface unreached.
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.send("Page.navigate", { url: `${BASE}/race-fit-harness.html?surface=${surface}` });
    const ok = await waitFor(() => ev(`window.__harnessReady === true`), 120000, `${surface} harness ready (attempt ${attempt + 1})`);
    if (!ok) continue;
    await ev(`window.__setRace(${JSON.stringify(race)})`);
    const anchor = await waitFor(() => rectOf(anchorSel), 60000, `${surface} anchor ${anchorSel}`);
    await sleep(900);
    if (anchor) return true;
  }
  return false;
}
const has = (srcs, frag) => srcs.some((s) => s.includes(frag));
const tourNext = async () => {
  const btns = await ev(`(() => Array.from(document.querySelectorAll('[data-testid="camp-tour-bar"] button')).map((b) => { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, t: b.textContent || "" }; }))()`);
  const nxt = (btns || []).find((b) => /Next/.test(b.t));
  if (!nxt) return false;
  await T(nxt.x, nxt.y);
  await sleep(700);
  return true;
};

// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 90 && !up; i++) { try { const r = await fetch(`${BASE}/race-fit-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[race-fit] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }

const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });

try {
  // --- leg 1: NEPHILIM CAMP -------------------------------------------------
  await gotoSurface("camp", "nephilim", '[data-testid="camp-stage"]');
  let srcs = await imgSrcs();
  check("camp nephilim: ground is the cradle family skin", has(srcs, "/art/cradle/nephilim-skin.webp"), srcs.find((s) => s.includes("skin")) ?? "no skin img");
  check("camp nephilim: NO shared Draconian colony ground", !has(srcs, "colony-ground"), "");
  check("camp nephilim: proving door wears the Nephilim Thunder", has(srcs, "/art/troops/nephilim-thunder.webp"), "");
  check("camp nephilim: formation door wears the Nephilim Longeye", has(srcs, "/art/troops/nephilim-longeye.webp"), "");
  check("camp nephilim: barracks door wears the Nephilim Warden", has(srcs, "/art/troops/nephilim-warden.webp"), "");
  check("camp nephilim: no shared troop cut stands at a door", !has(srcs, "/art/rooms/shared/troop-"), "");
  check("camp nephilim: officer cuts untouched (vesper/semira/enki/officer shared)", has(srcs, "/art/rooms/shared/vesper.webp") && has(srcs, "/art/rooms/shared/semira.webp") && has(srcs, "/art/rooms/shared/enki.webp") && has(srcs, "/art/rooms/shared/officer.webp"), "");
  await shot("nephilim-camp");
  // the tour: ONE forward walk (Operations is the LAST stop and the
  // Shipyard stands earlier) — capture both lines as they pass.
  await tapTestId("camp-tour-start");
  await sleep(700);
  let opsLine = "", shipLine = "";
  for (let i = 0; i < 14; i++) {
    const t = (await textOf('[data-testid="camp-tour-bar"]')) ?? "";
    if (t.includes("globe peeled")) { opsLine = t; await shot("nephilim-camp-tour-operations"); break; }
    if (t.includes("Ships are born")) shipLine = t;
    if (!(await tourNext())) break;
  }
  check("camp nephilim: tour names the Nephilim way", opsLine.includes("the Nephilim way"), opsLine.slice(0, 140));
  check("camp nephilim: tour does NOT say the Draconian way", !opsLine.includes("Draconian way"), "");
  check("camp nephilim: shipyard line — born, never healed", shipLine.includes("Ships are born under that beam") && !shipLine.includes("healed"), shipLine.slice(0, 140));
  check("camp nephilim: no page errors", (await errors()).length === 0, (await errors()).join(" | ").slice(0, 200));

  // --- leg 2: NEPHILIM BARRACKS ---------------------------------------------
  await gotoSurface("barracks", "nephilim", '[data-testid="barracks-holding-skin"]');
  const plate = await textOf('[data-testid="barracks-holding-skin"]');
  check("barracks nephilim: holding plate names the Nephilim troops banner", !!plate && plate.includes("Nephilim") && plate.includes("troops banner"), plate ?? "no plate");
  srcs = await imgSrcs();
  check("barracks nephilim: the cave stands the Nephilim Warden", has(srcs, "/art/troops/nephilim-warden.webp"), "");
  check("barracks nephilim: no Draconian cave cut stands", !has(srcs, "/art/rooms/barracks/"), srcs.filter((s) => s.includes("barracks")).join(","));
  await shot("nephilim-barracks-cave");
  // spin the warden past his back arc: the front must be carried around
  const fig = await ev(`(() => { const i = Array.from(document.querySelectorAll("img")).find((x) => (x.getAttribute("src") || "").includes("nephilim-warden")); if (!i) return null; const r = i.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (fig) { await libDrag(page, fig.x - 60, fig.y, fig.x + 60, fig.y, 14); await sleep(600); }
  srcs = await imgSrcs();
  check("barracks nephilim: spun past the back arc — front carried around (no Draconian back)", has(srcs, "/art/troops/nephilim-warden.webp") && !has(srcs, "warden-back"), "");
  const wall = await ev(`(() => document.body.innerText)()`);
  check("barracks nephilim: the wall names the portrait set's missing back", wall.includes("no back was drawn for his race's portrait set"), "");
  await shot("nephilim-barracks-spun");
  // quarters face → the field slate figures
  await tapTestId("cave-quarters-door");
  await sleep(900);
  srcs = await imgSrcs();
  check("barracks nephilim: quarters slate figures wear Nephilim portraits", has(srcs, "/art/troops/nephilim-"), srcs.filter((s) => s.includes("troops")).slice(0, 4).join(","));
  await shot("nephilim-barracks-quarters");
  check("barracks nephilim: no page errors", (await errors()).length === 0, (await errors()).join(" | ").slice(0, 200));

  // --- leg 3: NEPHILIM FORMATION --------------------------------------------
  await gotoSurface("formation", "nephilim", '[data-testid="room-stage-formation"]');
  await sleep(1600); // let the one missing portrait 404 + fall back
  srcs = await imgSrcs();
  check("formation nephilim: rail wears the Nephilim Warden", has(srcs, "/art/troops/nephilim-warden.webp"), "");
  check("formation nephilim: rail wears the Nephilim Thunder", has(srcs, "/art/troops/nephilim-thunder.webp"), "");
  check("formation nephilim: NO nephilim-reaver src stands (it is not on disk)", !has(srcs, "nephilim-reaver"), "");
  check("formation nephilim: the Reaver stands on the GENERIC portrait — the tabs' treatment", has(srcs, "/art/troops/reaver.webp"), srcs.filter((s) => s.includes("reaver")).join(","));
  // the five KIND cuts specifically — the kind-less distance mark
  // on the locked Squad Six stand (troop-distance.webp) is not a
  // race's figure and stands by design.
  check("formation nephilim: no shared Draconian troop cut stands", !srcs.some((s) => /\/art\/rooms\/shared\/troop-(warden|bulwark|longeye|reaver|thunder)\.webp/.test(s)), srcs.filter((s) => s.includes("shared/troop")).join(","));
  await shot("nephilim-formation");
  check("formation nephilim: no page errors", (await errors()).length === 0, (await errors()).join(" | ").slice(0, 200));

  // --- leg 4: NEPHILIM RADAR --------------------------------------------------
  await gotoSurface("radar", "nephilim", '[data-testid="radar-holding-skin"]');
  const rplate = await textOf('[data-testid="radar-holding-skin"]');
  check("radar nephilim: holding plate names the Nephilim warroom banner", !!rplate && rplate.includes("Nephilim") && rplate.includes("warroom"), rplate ?? "no plate");
  srcs = await imgSrcs();
  check("radar nephilim: watch field stands on the warroom family ground", has(srcs, "/art/warroom/nephilim-skin.webp"), "");
  check("radar nephilim: NO shared colony ground on the field", !has(srcs, "colony-ground"), "");
  check("radar nephilim: the post figure is a Nephilim Longeye", has(srcs, "/art/troops/nephilim-longeye.webp"), "");
  await shot("nephilim-radar");
  check("radar nephilim: no page errors", (await errors()).length === 0, (await errors()).join(" | ").slice(0, 200));

  // --- leg 5: NEPHILIM BEACHHEAD ----------------------------------------------
  await gotoSurface("beachhead", "nephilim", '[data-testid="beachhead-holding-skin"]');
  const bplate = await textOf('[data-testid="beachhead-holding-skin"]');
  check("beachhead nephilim: holding plate names the Nephilim cradle", !!bplate && bplate.includes("Nephilim") && bplate.includes("cradle"), bplate ?? "no plate");
  srcs = await imgSrcs();
  check("beachhead nephilim: apron figures wear Nephilim portraits", has(srcs, "/art/troops/nephilim-warden.webp") && has(srcs, "/art/troops/nephilim-thunder.webp"), srcs.filter((s) => s.includes("troops")).slice(0, 5).join(","));
  check("beachhead nephilim: the column rides a Nephilim Bulwark", has(srcs, "/art/troops/nephilim-bulwark.webp"), "");
  check("beachhead nephilim: no shared Draconian troop cut stands", !has(srcs, "/art/rooms/shared/troop-"), "");
  await shot("nephilim-beachhead");
  check("beachhead nephilim: no page errors", (await errors()).length === 0, (await errors()).join(" | ").slice(0, 200));

  // --- leg 6: NEPHILIM OPERATIONS ----------------------------------------------
  await gotoSurface("operations", "nephilim", '[data-testid="room-stage-operations"]');
  await sleep(1200);
  srcs = await imgSrcs();
  check("operations nephilim: site figures wear Nephilim portraits", has(srcs, "/art/troops/nephilim-"), srcs.filter((s) => s.includes("troops")).slice(0, 4).join(","));
  check("operations nephilim: no shared Draconian troop cut at a site", !has(srcs, "/art/rooms/shared/troop-"), "");
  check("operations nephilim: the tear ground stands untouched (shared dark ground)", has(srcs, "colony-ground-dark"), "");
  await shot("nephilim-operations");
  check("operations nephilim: no page errors", (await errors()).length === 0, (await errors()).join(" | ").slice(0, 200));

  // --- leg 7: NEPHILIM SHIPYARD (control — poured behavior) ---------------------
  await gotoSurface("shipyard", "nephilim", '[data-testid="shipyard-holding-skin"]');
  const spl = await textOf('[data-testid="shipyard-holding-skin"]');
  check("shipyard nephilim (control): the poured holding plate still stands", !!spl && spl.includes("Nephilim"), spl ?? "no plate");
  await shot("nephilim-shipyard-control");

  // --- leg 8: NEPHILIM COCKPITS ---------------------------------------------------
  await gotoSurface("buggy", "nephilim", '[data-testid="buggy-cockpit-holding-skin"]');
  const bpl = await textOf('[data-testid="buggy-cockpit-holding-skin"]');
  check("buggy cockpit nephilim: cradle holding plate stands", !!bpl && bpl.includes("Nephilim") && bpl.includes("cradle"), bpl ?? "no plate");
  srcs = await imgSrcs();
  check("buggy cockpit nephilim: the room stands lit on the cradle skin", has(srcs, "/art/cradle/nephilim-skin.webp"), "");
  await shot("nephilim-buggy-cockpit");
  await gotoSurface("ship", "nephilim", '[data-testid="ship-cockpit-holding-skin"]');
  const shpl = await textOf('[data-testid="ship-cockpit-holding-skin"]');
  check("ship cockpit nephilim: cradle holding plate stands", !!shpl && shpl.includes("Nephilim") && shpl.includes("cradle"), shpl ?? "no plate");
  await shot("nephilim-ship-cockpit");
  check("cockpits nephilim: no page errors", (await errors()).length === 0, (await errors()).join(" | ").slice(0, 200));

  // --- leg 9: DRACONIAN CONTROL -----------------------------------------------------
  await gotoSurface("camp", "draconians", '[data-testid="camp-stage"]');
  srcs = await imgSrcs();
  check("camp draconian (control): the shared colony ground stands", has(srcs, "colony-ground"), "");
  check("camp draconian (control): doors wear the Lab cuts", has(srcs, "/art/rooms/shared/troop-thunder.webp") && has(srcs, "/art/rooms/shared/troop-longeye.webp") && has(srcs, "/art/rooms/barracks/warden-front.webp"), "");
  check("camp draconian (control): no per-race portrait stands", !has(srcs, "/art/troops/draconians-"), "");
  await shot("draconian-camp");
  await gotoSurface("barracks", "draconians", '[data-testid="room-stage-barracks"]');
  check("barracks draconian (control): NO holding plate", (await textOf('[data-testid="barracks-holding-skin"]')) === null, "");
  srcs = await imgSrcs();
  check("barracks draconian (control): the cave stands the Lab warden front", has(srcs, "/art/rooms/barracks/warden-front.webp"), "");
  await shot("draconian-barracks");
  await gotoSurface("formation", "draconians", '[data-testid="room-stage-formation"]');
  srcs = await imgSrcs();
  check("formation draconian (control): rail wears the Lab cuts", has(srcs, "/art/rooms/shared/troop-warden.webp"), "");
  await gotoSurface("radar", "draconians", '[data-testid="radar-holo"]');
  check("radar draconian (control): NO holding plate", (await textOf('[data-testid="radar-holding-skin"]')) === null, "");
  srcs = await imgSrcs();
  check("radar draconian (control): the field stands on the shared colony ground", has(srcs, "colony-ground"), "");
  check("radar draconian (control): the post figure is the Lab Longeye cut", has(srcs, "/art/rooms/shared/troop-longeye.webp"), "");
  await gotoSurface("beachhead", "draconians", '[data-testid="room-stage-beachhead"]');
  check("beachhead draconian (control): NO holding plate", (await textOf('[data-testid="beachhead-holding-skin"]')) === null, "");
  srcs = await imgSrcs();
  check("beachhead draconian (control): figures wear the Lab cuts", has(srcs, "/art/rooms/shared/troop-"), "");
  await gotoSurface("buggy", "draconians", '[data-testid="room-stage-buggy-cockpit"]');
  check("buggy cockpit draconian (control): NO holding plate", (await textOf('[data-testid="buggy-cockpit-holding-skin"]')) === null, "");
  check("draconian control: no page errors", (await errors()).length === 0, (await errors()).join(" | ").slice(0, 200));
} catch (e) {
  check("drive completed without rig exception", false, String(e && e.message || e).slice(0, 300));
} finally {
  const fails = results.filter((r) => !r.ok);
  console.log(`\n[race-fit] ${results.length - fails.length}/${results.length} PASS${fails.length ? ` — FAILURES: ${fails.map((f) => f.name).join(" · ")}` : ""}`);
  try { await browser.close(); } catch {}
  try { chromeProc.kill(); } catch {}
  vite.kill();
  process.exit(fails.length ? 1 : 0);
}
