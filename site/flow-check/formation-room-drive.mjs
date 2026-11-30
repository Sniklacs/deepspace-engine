// ============================================================================
// FORMATION ROOM DRIVE — the whole journey at phone frame 412×915,
// against the REAL FormationRoom mounted by the dev harness
// (src/harness/formation-harness.tsx, fabricated state, recorded
// server verbs):
//   enter → zero-kind rail tap reads its true next step
//   → flick each ready kind onto the field (scuttle)
//   → brush one around → comms plate (cell + clock, re-role, speaker)
//   → long-hold pop-up with the Bulge pentagon
//   → THE WEDGE by command-ship delivery → RECORD (savePlan verb)
//   → clear the field to the rail → CALL BACK from the rim carving
//   → radar steps + tower verdict both ways → MAKE a new formation
//   → battle seam: the recorded plan stages real units through
//     formation-entry.placedUnitsFromPlan (the deploy-loadout seam)
//   → LEAVE door fires.
// Run: cd site && bun flow-check/formation-room-drive.mjs
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4731";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9571";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-formation-room/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-formation-room";
const W = 412, H = 915;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[formation] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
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
const groups = () => ev(`[...document.querySelectorAll('[data-group-id]')].map(el => { const r = el.getBoundingClientRect(); return { id: el.dataset.groupId, aria: el.getAttribute('aria-label') || '', x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }; })`);
const calls = () => ev(`window.__calls`);
async function flick(x1, y1, x2, y2, totalMs = 70) {
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1, id: 1 }] });
  const steps = 3;
  for (let i = 1; i <= steps; i++) {
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps, id: 1 }] });
    await sleep(totalMs / steps);
  }
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[formation] waitFor TIMEOUT: ${label}`);
  return null;
}

// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/formation-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[formation] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }

const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });
await page.send("Page.navigate", { url: `${BASE}/formation-harness.html` });

try {
  // --- leg 0: enter ---------------------------------------------------------
  const field = await waitFor(() => rectOf('[data-testid="flick-field"]'), 45000, "flick field mounts");
  check("enter: the room mounts, field stands", !!field);
  await sleep(900);
  await shot("entry");
  const g0 = await groups();
  check("entry: the filed warden group stands on the field", g0.length === 1 && /Warden/.test(g0[0].aria), `${g0.length} groups`);
  const thunderSub = await textOf('[data-testid="rail-kind-thunder"]');
  check("entry: thunder stands on the rail at zero loaded", !!thunderSub && /AT HOME 7/.test(thunderSub), thunderSub?.slice(0, 60) ?? "missing");
  const rim2 = await rectOf('[data-testid="rim-formation-formation-2"]');
  check("entry: the second recorded formation is carved at the far rim", !!rim2);
  const shapes = await ev(`document.querySelectorAll('[data-testid^="rim-shape-"]').length`);
  check("entry: six shape carvings stand in the rim rock", shapes === 6, `${shapes}`);
  check("entry: warden life reads off the wounded roster (83%)", /life 83 percent/.test(g0[0].aria), g0[0].aria.slice(0, 90));

  // --- leg 1: zero kind -----------------------------------------------------
  await tapTestId("rail-kind-thunder");
  await sleep(350);
  const line1 = await textOf('[data-testid="formation-officer-line"]');
  check("zero kind: thunder tap speaks the true next step (loading deck)", !!line1 && /Thunder/.test(line1) && /loading deck/i.test(line1), line1?.slice(0, 90) ?? "missing");
  await shot("zero-kind");

  // --- leg 2: flick each ready kind onto the field --------------------------
  const fieldRect = await rectOf('[data-testid="flick-field"]');
  const spots = { longeye: [0.24, 0.30], bulwark: [0.70, 0.34], reaver: [0.30, 0.62] };
  for (const [kind, [fx, fy]] of Object.entries(spots)) {
    await tapTestId(`rail-kind-${kind}`);
    await sleep(300);
    const held = await rectOf('[data-testid="formation-held-banner"]');
    if (!held) { check(`flick ${kind}: taken in hand from the rail`, false, "no held banner"); continue; }
    const tx = fieldRect.left + fieldRect.w * fx, ty = fieldRect.top + fieldRect.h * fy;
    if (kind === "longeye") {
      // the scuttle proof: a real flick — the figure flies and the
      // hand is already free at launch.
      await flick(tx - 16, ty + 110, tx, ty - 30, 70);
      await sleep(40);
      await shot("scuttle-midflight");
    } else {
      // a tap on bare ground places the held troop where the finger
      // lands (the flick's zero-velocity case).
      await T(tx, ty);
    }
    await sleep(500);
    const gs = await groups();
    check(`flick ${kind}: scuttles onto the field`, gs.some((g) => new RegExp(kind, "i").test(g.aria)), `${gs.length} groups`);
  }
  const gAll = await groups();
  check("field: four groups stand (warden + three flicked)", gAll.length === 4, `${gAll.length}`);
  await shot("field-filled");

  // --- leg 3: brush ----------------------------------------------------------
  const reaverBefore = (await groups()).find((g) => /Reaver/.test(g.aria));
  await libDrag(page, reaverBefore.x, reaverBefore.y, reaverBefore.x + 64, reaverBefore.y - 30, 16);
  await sleep(450);
  const reaverAfter = (await groups()).find((g) => /Reaver/.test(g.aria));
  const brushed = reaverAfter && Math.hypot(reaverAfter.x - reaverBefore.x, reaverAfter.y - reaverBefore.y) > 22;
  check("brush: the reaver figure moves under the finger and settles", !!brushed, reaverAfter ? `moved ${Math.round(Math.hypot(reaverAfter.x - reaverBefore.x, reaverAfter.y - reaverBefore.y))}px` : "lost");
  await shot("brushed");

  // --- leg 4: comms plate ----------------------------------------------------
  const wardenFig = (await groups()).find((g) => /Warden/.test(g.aria));
  await T(wardenFig.x, wardenFig.y);
  await sleep(450);
  const commsText = await textOf('[data-testid="formation-comms"]');
  check("comms: tap raises the plate", !!commsText, commsText?.slice(0, 60) ?? "missing");
  check("comms: the plate carries the under-finger facts (cell + entry clock)", !!commsText && /[A-F][1-4]/.test(commsText) && /T\+/.test(commsText), commsText?.slice(0, 110) ?? "missing");
  await shot("comms");
  await tapTestId("comms-role-FLANK_RIGHT");
  await sleep(300);
  await tapTestId("comms-speaker");
  await sleep(300);
  await tapTestId("comms-close");
  await sleep(300);
  const commsGone = await rectOf('[data-testid="formation-comms"]');
  check("comms: re-role + speaker fire, plate closes", !!commsText && !commsGone);

  // --- leg 5: long-hold pop-up ------------------------------------------------
  const bulwarkFig = (await groups()).find((g) => /Bulwark/.test(g.aria));
  if (!bulwarkFig) { check("pop-up: bulwark figure still on the field", false, "missing"); throw new Error("bulwark figure missing — field state lost"); }
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: bulwarkFig.x, y: bulwarkFig.y, id: 1 }] });
  await sleep(800);
  const popText = await textOf('[data-testid="formation-popup"]');
  const bulge = await rectOf('[data-testid="popup-bulge"]');
  check("pop-up: long-hold raises the hologram with the Bulge pentagon", !!popText && !!bulge, popText?.slice(0, 80) ?? "missing");
  const popRect = await ev(`(() => { const p = document.querySelector('[data-testid="formation-popup"]')?.getBoundingClientRect(); const f = document.querySelector('[data-testid="flick-field"]')?.getBoundingClientRect(); if (!p || !f) return null; return { left: p.left - f.left, right: f.right - p.right }; })()`);
  check("pop-up: the whole panel stands inside the field (pentagon never clipped)", !!popRect && popRect.left >= -1 && popRect.right >= -1, popRect ? `left margin ${Math.round(popRect.left)}px, right margin ${Math.round(popRect.right)}px` : "missing");
  await shot("popup");
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(300);

  // --- leg 6: THE WEDGE by ship ----------------------------------------------
  await tapTestId("rim-shape-wedge");
  await sleep(500);
  await shot("ship-delivering");
  await sleep(2800);
  const gWedge = await groups();
  check("shape: THE WEDGE delivered by the ship, four groups stand", gWedge.length === 4, `${gWedge.length}`);
  await shot("wedge");

  // --- leg 7: RECORD -----------------------------------------------------------
  await tapTestId("formation-record");
  await sleep(500);
  const saveCalls = (await calls()).filter((c) => c.verb === "savePlan");
  const savedGroups = saveCalls[0]?.args?.plan?.groups ?? [];
  check("record: RECORD carves the plan through the save verb", saveCalls.length === 1 && savedGroups.length === 4, `${saveCalls.length} calls, ${savedGroups.length} groups`);
  await shot("recorded");

  // --- leg 8: clear the field ---------------------------------------------------
  for (let i = 0; i < 5; i++) {
    const gs = await groups();
    if (gs.length === 0) break;
    const fr = await rectOf('[data-testid="flick-field"]');
    await flick(gs[0].x, gs[0].y, gs[0].x, fr.top + fr.h - 4, 60);
    await sleep(420);
  }
  const gCleared = await groups();
  check("clear: every figure flicked back to the rail", gCleared.length === 0, `${gCleared.length} left`);
  await shot("cleared");

  // --- leg 9: CALL BACK from the rim ---------------------------------------------
  // A starved renderer can eat a tap (the flow rig's documented
  // artifact); a player taps again — so do we, up to three times.
  // The leg only passes when a tap visibly calls the formation back.
  let gBack = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    await tapTestId("rim-formation-formation-1");
    await sleep(2900);
    gBack = await groups();
    if (gBack.length > 0) break;
  }
  check("call back: the rim carving calls the filed formation back", gBack.length === 4, `${gBack.length} groups`);
  const fr2 = await rectOf('[data-testid="flick-field"]');
  const posOk = savedGroups.every((sg) => {
    // figure rect centre = anchor − 0.38 × height (the −88% stand)
    const want = { x: fr2.left + (sg.x / 1.5) * fr2.w, y: fr2.top + (sg.y / 1.5) * fr2.h };
    return gBack.some((g) => Math.abs(g.x - want.x) < 24 && Math.abs(g.y - (want.y - 0.38 * g.h)) < 24);
  });
  check("call back: figures stand at the filed positions", posOk);
  await shot("recalled");

  // --- leg 10: radar ---------------------------------------------------------------
  const radar0 = await textOf('[data-testid="formation-radar"]');
  check("radar: no tower held reads dark", !!radar0 && /no tower/i.test(radar0), radar0 ?? "missing");
  await ev(`window.__setRadar(true)`);
  await sleep(500);
  const radar1 = await textOf('[data-testid="formation-radar"]');
  check("radar: a held tower lights the instrument at 400 m", !!radar1 && /400/.test(radar1), radar1 ?? "missing");
  await tapTestId("formation-radar");
  await sleep(250);
  const radar2 = await textOf('[data-testid="formation-radar"]');
  await tapTestId("formation-radar");
  await sleep(250);
  const radar3 = await textOf('[data-testid="formation-radar"]');
  check("radar: taps step the range in — 200 ×2, 100 ×4 (the Lab's steps)", !!radar2 && /200/.test(radar2) && !!radar3 && /100/.test(radar3), `${radar2} → ${radar3}`);
  await shot("radar");

  // --- leg 11: MAKE a new formation --------------------------------------------------
  const nameInput = '[data-testid="formation-formwork"] input[type="text"]';
  await ev(`(() => { const el = document.querySelector(${JSON.stringify(nameInput)}); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(el, 'Third Fang'); el.dispatchEvent(new Event('input', { bubbles: true })); return el.value; })()`);
  await sleep(250);
  const heroText = await textOf('[data-testid="formation-hero-stone"]');
  check("make: the hero stone stands on a free leader (Mahaway)", !!heroText && /Mahaway/.test(heroText), heroText ?? "missing");
  await tapTestId("formation-make");
  await sleep(600);
  const createCalls = (await calls()).filter((c) => c.verb === "createFormation");
  check("make: CARVE NEW fires the create verb with name + leader", createCalls.length === 1 && createCalls[0].args.name === "Third Fang" && createCalls[0].args.heroId === "hero-mahaway", JSON.stringify(createCalls[0]?.args ?? null));
  const sub = await ev(`document.querySelector('h1')?.parentElement?.textContent || ''`);
  check("make: the new formation stands selected, empty field", /Third Fang/.test(sub), sub.slice(0, 60));
  await shot("made");

  // --- leg 12: battle seam — the recorded plan stages real units ----------------------
  const seam = await ev(`(async () => {
    const mod = await import('/src/game/formation-entry.ts');
    const plan = ${JSON.stringify({ groups: savedGroups, updatedAt: 1 })};
    const picks = [
      { type: 'warden', tier: 1, count: 10 },
      { type: 'longeye', tier: 1, count: 4 },
      { type: 'bulwark', tier: 1, count: 6 },
      { type: 'reaver', tier: 1, count: 8 },
    ];
    const placed = mod.placedUnitsFromPlan(plan, picks);
    const byType = {};
    for (const u of placed) { (byType[u.type] ??= []).push(u.vector); }
    return { total: placed.length, byType };
  })()`, true);
  const planRoles = {};
  for (const sg of savedGroups) planRoles[sg.type] = sg.role;
  const seamOk = seam && seam.total === 28 && Object.entries(planRoles).every(([t, role]) =>
    (seam.byType[t] ?? []).length > 0 && seam.byType[t].every((v) => v === role));
  check("battle seam: placedUnitsFromPlan stages all 28 bodies under the recorded plan's roles", !!seamOk, JSON.stringify(seam?.byType ?? seam));

  // --- leg 13: leave ------------------------------------------------------------------
  await tapTestId("room-leave-door");
  await sleep(300);
  const leaveCalls = (await calls()).filter((c) => c.verb === "leave");
  check("leave: the door fires back to camp", leaveCalls.length === 1);

  const errs = await ev(`window.__errors || []`);
  // The vite dev client's HMR websocket cannot open through the
  // harness's loopback setup and reports an unhandled rejection —
  // dev-server infra noise, not the room. Everything else counts.
  const realErrs = (errs || []).filter((e) => !/WebSocket closed without opened/.test(e));
  check("no page exceptions across the whole journey", Array.isArray(errs) && realErrs.length === 0, realErrs.slice(0, 3).join(" | ") || (errs?.length ? "(only the vite HMR websocket rejection)" : ""));
} catch (e) {
  check("drive completed without a driver crash", false, String(e?.message ?? e).slice(0, 200));
  try { await shot("crash"); } catch {}
} finally {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n[formation] ${results.length - failed.length}/${results.length} legs passed`);
  try { chromeProc.kill(); } catch {}
  vite.kill();
  process.exit(failed.length ? 1 : 0);
}
