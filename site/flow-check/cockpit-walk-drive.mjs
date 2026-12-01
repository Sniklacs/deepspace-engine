// ============================================================================
// THE COCKPIT WALK — the owner's "big baby", walked end to end on
// glass, 390×844, against the REAL components mounted by the cockpit
// harness (src/harness/cockpit-harness.tsx; founded Grays colony,
// heroes earned; play.tsx's fit door / GET IN / board routing copied
// verbatim in miniature — every verb lands on the real game
// functions and the real GroundView):
//
//   camp → Buggy Cockpit: the Grays painting stands (no holding
//     plate) · the Grays 3D buggy stands · wheel/stick/throttle cuts
//     stand · Driver + Gunner stones appoint / stand down through
//     the real fit record · the empty Gunner post reports plainly.
//   GET IN (buggy): the board door walks him to her ground and into
//     her seat · the dash stands (wheel/throttle/aim stick) · keys
//     roll her (probe speed/heading over time) · JUMP OUT leaves
//     him at her side · First fight fields the Chorus · the POSTED
//     GUNNER fires the cage gun himself (a member's hp pays while
//     the hero never fires) · close → room → leave → camp, exact.
//   camp → Ship Cockpit: the Grays painting stands · all four posts
//     stand, appoint / stand down, empty reports plain · GET IN
//     with NO crew: dash (jet stick / throttle / snapback / FIRE),
//     hull + tank reads stand · FIRE held from the command seat ·
//     throttle lifts her · Bring her down · Step out.
//   the serve chain on glass: posts appointed IN THE ROOM → GET IN
//     → fight → the Logistics rundown stands with live contacts ·
//     the paint door answers with its judge's line (server-judged:
//     no colony link in this harness) · the Gunner panel: the
//     empty-post report stands with no gunner posted, and is GONE
//     for the gunner the room appointed.
//   Watchers: both rooms keep the honest holding skin, plate up,
//     model + seats standing.
//
// Run: cd site && bun flow-check/cockpit-walk-drive.mjs
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4743";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9583";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/cockpit-wiring-2026-11-30/shots";
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "grays-world", WORLD_NAME: "The Grays Expanse", RACE_LOCK: "grays", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-cockpit-walk";
const W = 390, H = 844;

const results = [];
let page = null;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[walk] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOTE: ${detail}` });
  console.log(`[walk] NOTE  ${name} — ${detail}`);
}
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  console.log(`[walk] shot ${p}`);
  return p;
}
const ev = (expr, awaitPromise = false) => evaluate(page, expr, awaitPromise);
const rectOf = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
const present = (sel) => ev(`!!document.querySelector(${JSON.stringify(sel)})`);
const textOf = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);
const tabNow = () => ev(`document.querySelector('[data-testid="harness-tab-now"]')?.textContent`);
const fits = () => ev(`window.__walk ? window.__walk.fits() : null`);
const fitLog = () => ev(`window.__walk ? window.__walk.fitLog() : []`);
const bodyHas = (s) => ev(`document.body.innerText.includes(${JSON.stringify(s)})`);
const ground = (fn) => ev(`(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); if (!c) return null; try { return c.__ground.${fn}; } catch (e) { return { err: String(e) }; } })()`);
const seat = () => ground("seat()");
const fight = () => ground("fight()");
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[walk] waitFor TIMEOUT: ${label}`);
  return null;
}
const tapTestId = async (id) => {
  const r = await rectOf(`[data-testid="${id}"]`);
  if (!r) return false;
  await libTap(page, r.x, r.y);
  return true;
};
// The harness's own tab bar is scaffolding chrome, not a game
// surface: the ground's full-viewport layers paint over it, so a
// coordinate tap lands on the ground, not the bar (run 3 finding).
// Harness tabs are therefore clicked on the element directly —
// every GAME door in this walk is still tapped by coordinates.
const tapHarnessTab = async (id) => {
  await ev(`document.querySelector('[data-testid="${id}"]')?.click()`);
  await sleep(300);
  return true;
};
const mouseDown = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
const mouseUp = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
const mouseMove = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
async function holdTestId(id, ms) {
  const r = await rectOf(`[data-testid="${id}"]`);
  if (!r) return false;
  await mouseDown(r.x, r.y);
  await sleep(ms);
  await mouseUp(r.x, r.y);
  return true;
}
async function dragTestId(id, dx, dy, steps = 10) {
  const r = await rectOf(`[data-testid="${id}"]`);
  if (!r) return false;
  await mouseDown(r.x, r.y);
  for (let i = 1; i <= steps; i++) { await mouseMove(r.x + (dx * i) / steps, r.y + (dy * i) / steps); await sleep(30); }
  await mouseUp(r.x + dx, r.y + dy);
  return true;
}
const key = (type, code, k, vk) => page.send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
async function holdKey(code, k, vk, ms) {
  await key("keyDown", code, k, vk);
  await sleep(ms);
  await key("keyUp", code, k, vk);
}
// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/cockpit-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[walk] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }

const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason?.stack || e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });

/** Tap the n-th bench hero in a bench (buggy or ship) and return his hero id. */
async function tapBenchHero(benchTestidPrefix, n) {
  const ids = await ev(`[...document.querySelectorAll('[data-testid^="${benchTestidPrefix}"]')].map((e) => e.getAttribute('data-testid'))`);
  if (!ids || !ids.length) return null;
  const full = ids[Math.min(n, ids.length - 1)];
  const heroId = full.replace(`${benchTestidPrefix}`, "");
  const r = await rectOf(`[data-testid="${full}"]`);
  if (!r) return null;
  await libTap(page, r.x, r.y);
  await sleep(500);
  return heroId;
}

try {
  // ==========================================================================
  // GRAYS — CAMP → BUGGY COCKPIT ROOM
  // ==========================================================================
  await page.send("Page.navigate", { url: `${BASE}/cockpit-harness.html#grays` });
  const campUp = await waitFor(() => present('[data-testid="camp-stage"]'), 30000, "camp stage");
  check("camp: the camp stage stands", !!campUp);
  await sleep(1200);
  await shot("camp-grays");

  const enteredBuggy = await tapTestId("camp-place-buggy");
  check("camp: the Buggy Cockpit tile stands on the camp stage", enteredBuggy);
  const roomUp = await waitFor(() => present('[data-testid="buggy-get-in"]'), 20000, "buggy room");
  check("buggy room: entered from camp (GET IN door stands)", !!roomUp && (await tabNow()) === "room-buggy");
  await sleep(1500);

  // B1 — the Grays painting stands, no holding plate
  const skinSrc = await ev(`document.querySelector('[data-skin-source]')?.getAttribute('data-skin-source')`);
  const skinImg = await ev(`document.querySelector('[data-skin-source] img')?.getAttribute('src') ?? document.querySelector('img[src*="grays-cockpit"]')?.getAttribute('src')`);
  check("buggy room: skin source is the race painting", skinSrc === "race-painting", `source=${skinSrc}`);
  check("buggy room: the Grays cockpit painting is the room's skin", !!skinImg && skinImg.includes("buggy-cockpit/grays-cockpit.webp"), `img=${skinImg}`);
  check("buggy room: NO holding-skin plate", !(await present('[data-testid="buggy-cockpit-holding-skin"]')) && !(await bodyHas("Holding skin")));

  // B2 — the race's 3D buggy stands
  check("buggy room: the 3D buggy stand is present (buggy-room-model)", await present('[data-testid="buggy-room-model"]'));
  const glbStatus = await ev(`fetch('/art/vehicles/grays-buggy-3d.glb', { method: 'HEAD' }).then((r) => r.status).catch(() => 0)`, true);
  check("buggy room: grays-buggy-3d.glb serves (the model's own file)", glbStatus === 200, `status=${glbStatus}`);
  const modelCanvas = await waitFor(() => ev(`!!document.querySelector('[data-testid="buggy-room-model"] canvas')`), 25000, "model canvas");
  check("buggy room: the 3D stand renders (canvas up in the model stage)", !!modelCanvas);
  await shot("buggy-room-grays-painting-and-model");

  // B3 — the room's controls stand: wheel (in the GET IN door), throttle, stick cuts
  const cuts = await ev(`[...document.querySelectorAll('img')].map((i) => i.getAttribute('src'))`);
  check("buggy room: the wheel cut stands (worked into GET IN)", cuts.some((s) => s && s.includes("cockpit-wheel.webp")), "");
  check("buggy room: the throttle cut stands at its seat", cuts.some((s) => s && s.includes("cockpit-throttle.webp")), "");
  check("buggy room: the aim stick cut stands at its seat", cuts.some((s) => s && s.includes("cockpit-stick.webp")), "");
  const read = await textOf('[data-testid="buggy-room-read"]');
  check("buggy room: her parked read stands", !!read && read.length > 10, (read ?? "").slice(0, 80));

  // B4 — crew stones: appoint / stand down through the real fit record
  check("buggy room: Driver + Gunner stones stand", (await present('[data-testid="buggy-station-driver"]')) && (await present('[data-testid="buggy-station-gunner"]')));
  const emptyGunner = await textOf('[data-testid="buggy-gunner-post-empty"]');
  check("buggy room: empty Gunner post reports plainly on the room's face", !!emptyGunner && emptyGunner.includes("GUNNER POST IS EMPTY"), (emptyGunner ?? "").slice(0, 60));
  await tapTestId("buggy-station-driver");
  await sleep(300);
  const driverId = await tapBenchHero("buggy-bench-hero-", 0);
  let f = await fits();
  check("buggy room: appointing the Driver lands in the fit record", !!driverId && f?.buggy?.driverId === driverId, `driver=${driverId} fit=${JSON.stringify(f?.buggy)}`);
  await tapTestId("buggy-station-gunner");
  await sleep(300);
  const gunnerId = await tapBenchHero("buggy-bench-hero-", 0);
  f = await fits();
  check("buggy room: appointing the Gunner lands in the fit record", !!gunnerId && f?.buggy?.gunnerId === gunnerId, `gunner=${gunnerId} fit=${JSON.stringify(f?.buggy)}`);
  check("buggy room: with a gunner posted the empty report is gone", !(await present('[data-testid="buggy-gunner-post-empty"]')));
  const gunnerStone = await textOf('[data-testid="buggy-station-gunner"]');
  check("buggy room: the Gunner stone names its holder", !!gunnerStone && !gunnerStone.includes("stands empty"), (gunnerStone ?? "").replace(/\s+/g, " ").slice(0, 60));
  await shot("buggy-room-crew-posted");
  // stand the gunner down (tap his bench name — he holds it), then re-appoint for the ground leg
  await tapBenchHero("buggy-bench-hero-", 0);
  f = await fits();
  check("buggy room: tapping the holder stands the Gunner down", f?.buggy?.gunnerId == null, `fit=${JSON.stringify(f?.buggy)}`);
  check("buggy room: the empty report returns when the post empties", await present('[data-testid="buggy-gunner-post-empty"]'));
  const gunnerId2 = await tapBenchHero("buggy-bench-hero-", 0);
  f = await fits();
  check("buggy room: gunner re-appointed for the ground leg", !!gunnerId2 && f?.buggy?.gunnerId === gunnerId2, `gunner=${gunnerId2}`);

  // ==========================================================================
  // BUGGY — GET IN: the ground, the seat, the drive, the posted gunner
  // ==========================================================================
  // THE BENCH-OVER-DOOR PROOF (run 2's defect, fixed): a bench is
  // OPEN right now (the gunner bench, from the re-appointment
  // above). The door's center — where its label stands, on the
  // wheel's hub — must answer to the DOOR, not to a stone or a
  // bench name. In run 2 this point hit the Driver stone and the
  // tap never reached the door.
  const doorHit = await ev(`(() => { const b = document.querySelector('[data-testid="buggy-get-in"]'); if (!b) return null; const r = b.getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!el) return { hit: null }; const door = el.closest('[data-testid="buggy-get-in"]'); return { hit: door ? "buggy-get-in" : (el.getAttribute('data-testid') || el.tagName), benchOpen: !!document.querySelector('[data-testid="buggy-station-bench"]') }; })()`);
  check("buggy: with the bench OPEN, the GET IN door's center answers to the door itself (bench does not cover it)",
    !!doorHit && doorHit.hit === "buggy-get-in" && doorHit.benchOpen, JSON.stringify(doorHit));
  await shot("buggy-room-bench-open-door-clear");
  const getIn = await tapTestId("buggy-get-in");
  check("buggy: GET IN tapped in the room", getIn);
  const seatedBuggy = await waitFor(async () => { const s = await seat(); return s && s.mode === "buggy" ? s : null; }, 60000, "seated in the buggy on her ground");
  check("buggy: GET IN walks him to her ground and into her seat (probe mode=buggy)", !!seatedBuggy, JSON.stringify(seatedBuggy));
  check("buggy: the shell routed to the colony tab (the ground's host)", (await tabNow()) === "colony", `tab=${await tabNow()}`);
  const dashUp = await waitFor(() => present('[data-testid="cockpit-dash"]'), 20000, "cockpit dash");
  check("buggy seat: the cockpit dash stands in the seat", !!dashUp);
  check("buggy seat: wheel stands", await present('[data-testid="cockpit-wheel"]'));
  // The painted furniture (throttle cut / aim stick / needles)
  // renders only on the Lab-skin dash — CockpitDash's hasSkin is
  // source === "lab-painting" with Lab-measured hubs, a standing
  // deliberate non-coverage for race paintings (Job 1). Where the
  // dash carries its skin the furniture MUST stand; on the legacy
  // plate (a Grays seat today) the absence is recorded, not failed.
  if (await present('[data-testid="cockpit-skin"]')) {
    check("buggy seat: throttle stands", await present('[data-testid="cockpit-throttle"]'));
    check("buggy seat: aim stick stands", await present('[data-testid="cockpit-aim-stick"]'));
  } else {
    note("buggy seat: painted throttle/aim-stick furniture", "stands only on the Lab-skin dash; a Grays seat wears the legacy plate + wheel pod (named non-coverage, Job 1) — the drive/steer legs below prove the plate dash works");
  }
  await sleep(800);
  await shot("buggy-seat-dash");

  // drive: hold W to roll, then steer with ArrowRight while rolling
  const s0 = await seat();
  await holdKey("KeyW", "w", 87, 2600);
  const s1 = await seat();
  const rolled = s0 && s1 && s1.buggy && s0.buggy ? Math.hypot(s1.buggy.x - s0.buggy.x, s1.buggy.z - s0.buggy.z) : 0;
  check("buggy seat: throttle drives her — she ROLLS under power (probe displacement)", rolled > 1.5, `moved=${rolled.toFixed(1)}m speed=${s1?.buggy?.speed}`);
  await key("keyDown", "ArrowRight", "ArrowRight", 39);
  await key("keyDown", "KeyW", "w", 87);
  await sleep(1400);
  const s2 = await seat();
  await key("keyUp", "ArrowRight", "ArrowRight", 39);
  await key("keyUp", "KeyW", "w", 87);
  const turned = s1 && s2 && s1.buggy && s2.buggy ? Math.abs(s2.buggy.heading - s1.buggy.heading) : 0;
  check("buggy seat: steering turns her (probe heading changes under way)", turned > 0.05, `dHeading=${turned.toFixed(2)}`);
  await sleep(1200);
  await shot("buggy-driving");

  // JUMP OUT — leaves him at her side, on foot
  const jumpOut = await tapTestId("veh-jump-out");
  check("buggy seat: JUMP OUT stands in the seat stack", jumpOut);
  const onFoot = await waitFor(async () => { const s = await seat(); return s && s.mode === "foot" ? s : null; }, 20000, "on foot at her side");
  check("buggy: stepping out leaves him at her side on foot (probe mode=foot)", !!onFoot, JSON.stringify(onFoot?.mode));

  // FIRST FIGHT — the Chorus patrol is called onto the ground
  const ff = await tapTestId("ground-fight-start");
  check("ground: the First fight door stands on foot", ff);
  const fightUp = await waitFor(async () => { const f2 = await fight(); return f2 && f2.members && f2.members.length > 0 ? f2 : null; }, 30000, "fight members fielded");
  check("ground: the fight fields its Chorus members", !!fightUp, `members=${fightUp?.members?.length}`);
  await shot("ground-first-fight");

  // THE POSTED GUNNER — he fires the cage gun himself while the
  // driver stands off. The hero never touches a trigger in this
  // leg: any member hp that pays is the gun's work (or a named
  // other — distances are logged for the verdict).
  const heroShots0 = (await fight())?.heroShots ?? 0;
  let gunVerdict = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 110000 && !gunVerdict) {
    const f3 = await fight();
    const s3 = await seat();
    if (f3 && f3.members && s3) {
      const hurt = f3.members.find((m) => m.hp01 < 0.999);
      if (hurt) {
        const dBuggy = s3.buggy ? Math.hypot(hurt.x - s3.buggy.x, hurt.z - s3.buggy.z) : null;
        const dHero = Math.hypot(hurt.x - s3.pose.x, hurt.z - s3.pose.z);
        gunVerdict = { hurt, dBuggy, dHero, heroShots: f3.heroShots };
      }
    }
    if (!gunVerdict) await sleep(1500);
  }
  check("buggy: the POSTED GUNNER fires — a Chorus member's hp pays while the hero never fires",
    !!gunVerdict && gunVerdict.heroShots === heroShots0,
    gunVerdict ? `member=${gunVerdict.hurt.id} hp01=${gunVerdict.hurt.hp01} distToBuggy=${gunVerdict.dBuggy?.toFixed(1)}m distToHero=${gunVerdict.dHero?.toFixed(1)}m heroShots=${gunVerdict.heroShots}` : "no member hurt inside the watch window");
  await shot("buggy-posted-gunner-fires");

  // the way back: ground close → Cradle → the room → leave → camp
  const closeBtn = await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /Return|◀/.test(x.textContent + (x.getAttribute('aria-label') || ''))); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) }; })()`);
  check("ground: the Return door stands (back to the Cradle)", !!closeBtn, closeBtn?.text ?? "");
  if (closeBtn) { await libTap(page, closeBtn.x, closeBtn.y); await sleep(1200); }
  check("ground: closing the ground returns to the Cradle surface", !(await present('[data-testid="cockpit-dash"]')) && (await tabNow()) === "colony");
  await tapHarnessTab("harness-tab-room-buggy");
  const backInRoom = await waitFor(() => present('[data-testid="buggy-get-in"]'), 15000, "back in the buggy room");
  check("buggy room: reachable again after the ground (no dead end)", !!backInRoom);
  const leave = await tapTestId("room-leave-door");
  check("buggy room: the leave door stands", leave);
  await sleep(800);
  check("buggy room: leave returns to camp exactly", (await tabNow()) === "camp" && (await present('[data-testid="camp-stage"]')));

  // ==========================================================================
  // GRAYS — CAMP → SHIP COCKPIT ROOM
  // ==========================================================================
  await tapTestId("camp-place-ship-cockpit");
  const shipRoomUp = await waitFor(() => present('[data-testid="ship-get-in"]'), 20000, "ship room");
  check("ship room: entered from camp (GET IN door stands)", !!shipRoomUp && (await tabNow()) === "room-ship");
  await sleep(1500);

  // S1 — the Grays ship painting stands, no holding plate
  const shipSkinSrc = await ev(`document.querySelector('[data-skin-source]')?.getAttribute('data-skin-source')`);
  check("ship room: skin source is the race painting", shipSkinSrc === "race-painting", `source=${shipSkinSrc}`);
  check("ship room: the Grays ship cockpit painting is the room's skin", await bodyHas("ship-cockpit/grays-cockpit.webp") || (await ev(`!!document.querySelector('img[src*="ship-cockpit/grays-cockpit"]')`)), "");
  check("ship room: NO holding-skin plate", !(await present('[data-testid="ship-cockpit-holding-skin"]')) && !(await bodyHas("Holding skin")));
  const shipCuts = await ev(`[...document.querySelectorAll('img')].map((i) => i.getAttribute('src'))`);
  check("ship room: the jet stick cut stands (worked into GET IN)", shipCuts.some((s) => s && s.includes("ship-stick.webp")), "");
  check("ship room: the throttle cut stands at its seat", shipCuts.some((s) => s && s.includes("ship-throttle.webp")), "");
  await shot("ship-room-grays-painting");

  // S2 — all four posts: stand, appoint, stand down, plain empty reports
  const STATIONS = [
    { id: "pilot", fitKey: "pilotId" },
    { id: "gunner", fitKey: "gunnerId" },
    { id: "engineer", fitKey: "engineerId" },
    { id: "logistics", fitKey: "logisticsId" },
  ];
  for (const st of STATIONS) {
    check(`ship room: the ${st.id} post stands`, await present(`[data-testid="station-${st.id}"]`));
    check(`ship room: empty ${st.id} post reports plainly`, await present(`[data-testid="ship-post-empty-${st.id}"]`));
  }
  async function appointShipStation(st) {
    await tapTestId(`station-${st.id}`);
    await sleep(300);
    const before = (await fits())?.ship ?? {};
    for (let i = 0; i < 7; i++) {
      const heroId = await tapBenchHero("station-bench-hero-", i);
      if (!heroId) break;
      const now = (await fits())?.ship ?? {};
      if (now[st.fitKey] === heroId) {
        const others = STATIONS.filter((o) => o.fitKey !== st.fitKey).map((o) => now[o.fitKey]);
        if (!others.includes(heroId)) return heroId;
      }
      if (now[st.fitKey] && now[st.fitKey] !== before[st.fitKey]) return now[st.fitKey];
    }
    return (await fits())?.ship?.[st.fitKey] ?? null;
  }
  async function standDownShipStation(st) {
    await tapTestId(`station-${st.id}`);
    await sleep(300);
    const holderBtn = await ev(`(() => { const b = [...document.querySelectorAll('[data-testid^="station-bench-hero-"]')].find((x) => x.textContent.includes('holds it')); return b ? b.getAttribute('data-testid') : null; })()`);
    if (holderBtn) { await tapTestId(holderBtn); await sleep(400); }
  }
  const posted = {};
  for (const st of STATIONS) {
    posted[st.id] = await appointShipStation(st);
    const fNow = await fits();
    check(`ship room: appointing the ${st.id} lands in the fit record (the serving book)`, !!posted[st.id] && fNow?.ship?.[st.fitKey] === posted[st.id], `${st.id}=${posted[st.id]}`);
    check(`ship room: with the ${st.id} posted, his empty report is gone`, !(await present(`[data-testid="ship-post-empty-${st.id}"]`)));
  }
  await shot("ship-room-all-posts-posted");
  for (const st of STATIONS) {
    await standDownShipStation(st);
    const fNow = await fits();
    check(`ship room: standing the ${st.id} down empties the post`, fNow?.ship?.[st.fitKey] == null, `${st.id}=${fNow?.ship?.[st.fitKey]}`);
  }
  const emptyReports = await ev(`document.querySelectorAll('[data-testid^="ship-post-empty-"]').length`);
  check("ship room: all four empty reports stand again", emptyReports === 4, `count=${emptyReports}`);

  // ==========================================================================
  // SHIP — GET IN WITH NO CREW POSTED (the owner's Nov 10 ruling)
  // ==========================================================================
  const shipGetIn = await tapTestId("ship-get-in");
  check("ship: GET IN tapped in the room", shipGetIn);
  const seatedShip = await waitFor(async () => { const s = await seat(); return s && s.mode === "ship" ? s : null; }, 60000, "seated in the ship");
  check("ship: GET IN walks him to her ground and into her seat (probe mode=ship)", !!seatedShip, JSON.stringify(seatedShip));
  const shipDash = await waitFor(() => present('[data-testid="cockpit-dash"]'), 20000, "ship dash");
  check("ship seat: the cockpit dash stands in the seat", !!shipDash);
  check("ship seat: jet stick stands", await present('[data-testid="cockpit-jet-stick"]'));
  check("ship seat: throttle stands", await present('[data-testid="cockpit-throttle"]'));
  check("ship seat: snapback switch stands", await present('[data-testid="cockpit-snapback"]'));
  check("ship seat: FIRE stands at the command seat", await present('[data-testid="cockpit-ship-fire"]'));
  const hullPts = await textOf('[data-testid="cockpit-hull-points"]');
  check("ship seat: the hull readout stands", hullPts != null && hullPts !== "", `hull=${hullPts}`);
  const tankLine = await textOf('[data-testid="cockpit-tank-line"]');
  check("ship seat: the tank line stands (her tanks read from the seat)", tankLine != null && tankLine.trim().length > 0, (tankLine ?? "").trim().slice(0, 60));
  check("ship seat: the Recovery door stands in the seat stack (tanks load from the seat)", await present('[data-testid="veh-recovery-open"]'));
  await sleep(800);
  await shot("ship-seat-dash-no-crew");

  // the fight, called from the seat (the trigger pad in idle is its door in)
  const gf = await tapTestId("ground-fire");
  check("ship seat: the trigger pad stands in the seat", gf);
  const shipFight = await waitFor(async () => { const f2 = await fight(); return f2 && f2.members && f2.members.length > 0 ? f2 : null; }, 30000, "fight from the ship seat");
  check("ship seat: the fight fields from the seat (Chorus members stand)", !!shipFight, `members=${shipFight?.members?.length}`);

  // FIRE from the command seat with NO crew posted — hold the trigger
  const sfx0 = await ground("sfx()");
  const sfxCount0 = Array.isArray(sfx0) ? sfx0.length : 0;
  const held = await holdTestId("cockpit-ship-fire", 4200);
  check("ship seat: FIRE is press-and-hold live at the command seat", held);
  await sleep(600);
  const sfx1 = await ground("sfx()");
  const sfxCount1 = Array.isArray(sfx1) ? sfx1.length : 0;
  const fAfterFire = await fight();
  const memberPaid = fAfterFire?.members?.some((m) => m.hp01 < 0.999 || m.state === "dead");
  check("ship seat: FIRE with NO crew posted actually shoots (sfx log grows / a member pays)",
    sfxCount1 > sfxCount0 || !!memberPaid, `sfx ${sfxCount0}→${sfxCount1}, memberPaid=${!!memberPaid}`);
  await shot("ship-firing-no-crew");

  // flight: takeoff verb if she stands parked, then the thrust lever
  if (await present('[data-testid="veh-takeoff"]')) { await tapTestId("veh-takeoff"); await sleep(1000); }
  const alt0 = (await seat())?.ship?.altitudeM ?? 0;
  await dragTestId("cockpit-throttle", 0, -80, 12);
  let flightSeen = null;
  const ft0 = Date.now();
  while (Date.now() - ft0 < 9000 && !flightSeen) {
    const s = await seat();
    if (s?.ship && (s.ship.altitudeM > alt0 + 0.5 || s.ship.speed > 0.5)) flightSeen = s.ship;
    await sleep(500);
  }
  if (!flightSeen) { await holdKey("KeyW", "w", 87, 2500); const s = await seat(); if (s?.ship && (s.ship.altitudeM > alt0 + 0.5 || s.ship.speed > 0.5)) flightSeen = s.ship; }
  check("ship seat: the throttle lifts/moves her (probe altitude/speed answers)", !!flightSeen, flightSeen ? `alt=${flightSeen.altitudeM} speed=${flightSeen.speed} mode=${flightSeen.mode}` : `alt stayed ${alt0}`);
  await shot("ship-in-flight");
  // Bring her down
  const landBtn = (await present('[data-testid="veh-land-seat"]')) ? "veh-land-seat" : (await present('[data-testid="veh-land"]')) ? "veh-land" : null;
  check("ship seat: 'Bring her down' stands in the seat", !!landBtn, landBtn ?? "");
  if (landBtn) await tapTestId(landBtn);
  const landed = await waitFor(async () => { const s = await seat(); return s?.ship && s.ship.altitudeM <= alt0 + 0.6 ? s : null; }, 30000, "brought her down");
  check("ship: 'Bring her down' sets her back on the ground", !!landed, `alt=${landed?.ship?.altitudeM}`);
  // Step out
  const stepOut = await tapTestId("veh-jump-out");
  check("ship seat: Step out stands in the seat stack", stepOut);
  const shipFoot = await waitFor(async () => { const s = await seat(); return s && s.mode === "foot" ? s : null; }, 20000, "on foot at her side (ship)");
  check("ship: stepping out leaves him at her side on foot", !!shipFoot, `mode=${shipFoot?.mode}`);

  // ==========================================================================
  // SHIP — THE SERVE CHAIN, IN THE ROOM'S OWN APPOINTMENTS
  // ==========================================================================
  // back: ground close → Cradle → the ship room; post Gunner + Logistics
  const closeBtn2 = await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /Return|◀/.test(x.textContent + (x.getAttribute('aria-label') || ''))); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (closeBtn2) { await libTap(page, closeBtn2.x, closeBtn2.y); await sleep(1200); }
  await tapHarnessTab("harness-tab-room-ship");
  await waitFor(() => present('[data-testid="ship-get-in"]'), 15000, "ship room again");
  const gunnerStation = STATIONS[1];
  const logisticsStation = STATIONS[3];
  const postedGunner = await appointShipStation(gunnerStation);
  const postedLogistics = await appointShipStation(logisticsStation);
  const fServe = await fits();
  check("serve: Gunner + Logistics posted IN THE ROOM stand in the fit record",
    !!postedGunner && fServe?.ship?.gunnerId === postedGunner && !!postedLogistics && fServe?.ship?.logisticsId === postedLogistics,
    `gunner=${postedGunner} logistics=${postedLogistics}`);
  await shot("ship-room-serve-posts-posted");
  await tapTestId("ship-get-in");
  const seatedServe = await waitFor(async () => { const s = await seat(); return s && s.mode === "ship" ? s : null; }, 60000, "seated for the serve chain");
  check("serve: GET IN seats him with the room's crew aboard", !!seatedServe);
  await tapTestId("ground-fire");
  const serveFight = await waitFor(async () => { const f2 = await fight(); return f2 && f2.members && f2.members.length > 0 ? f2 : null; }, 30000, "serve fight fielded");
  check("serve: the fight fields (contacts for the rundown)", !!serveFight, `members=${serveFight?.members?.length}`);

  // the Logistics rundown: live contacts stand as rows; the paint door answers
  const rdOpen = await tapTestId("shipfc-rundown-open");
  check("serve: the rundown door stands in the seat stack", rdOpen);
  const rdUp = await waitFor(() => present('[data-testid="shipfc-rundown"]'), 15000, "rundown panel");
  check("serve: the Logistics rundown panel stands", !!rdUp);
  await sleep(1200);
  const rowCount = await ev(`document.querySelectorAll('[data-testid^="shipfc-row-"]').length`);
  const paintCount = await ev(`document.querySelectorAll('[data-testid^="shipfc-paint-"]').length`);
  check("serve: the rundown lists the live contacts as rows", rowCount > 0, `rows=${rowCount}`);
  check("serve: every row carries its paint door", paintCount > 0, `paint doors=${paintCount}`);
  await shot("ship-rundown-contacts");
  if (paintCount > 0) {
    const firstPaint = await ev(`document.querySelector('[data-testid^="shipfc-paint-"]')?.getAttribute('data-testid')`);
    await tapTestId(firstPaint);
    await sleep(1800);
    const judgeSpoke = (await bodyHas("paint cannot be laid from here")) || (await bodyHas("Target painted"));
    check("serve: tapping paint — the judge answers (paint is a server-judged record)", judgeSpoke,
      (await bodyHas("paint cannot be laid from here")) ? "no colony link in this harness: 'the paint cannot be laid from here'" : "painted");
    await shot("ship-paint-judge-answers");
  }
  await tapTestId("shipfc-rundown-close").catch(() => {});
  await sleep(400);

  // the Gunner panel: the room's gunner serves — no empty report
  const gnOpen = await tapTestId("shipfc-gunner-open");
  check("serve: the Gunner door stands in the seat stack", gnOpen);
  const gnUp = await waitFor(() => present('[data-testid="shipfc-gunner"]'), 15000, "gunner panel");
  check("serve: the Gunner panel stands", !!gnUp);
  await sleep(800);
  check("serve: with the room's gunner posted, the panel's empty-post report is GONE",
    !(await present('[data-testid="shipfc-gunner-post-empty"]')));
  await shot("ship-gunner-panel-posted");
  await tapTestId("shipfc-gunner-close").catch(() => {});
  await sleep(400);

  // ==========================================================================
  // SHIP — THE EMPTY GUNNER POST, IN THE PANEL'S OWN FACE
  // ==========================================================================
  await tapTestId("veh-jump-out");
  await waitFor(async () => { const s = await seat(); return s && s.mode === "foot" ? s : null; }, 20000, "on foot (serve session end)");
  const closeBtn3 = await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /Return|◀/.test(x.textContent + (x.getAttribute('aria-label') || ''))); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (closeBtn3) { await libTap(page, closeBtn3.x, closeBtn3.y); await sleep(1200); }
  await tapHarnessTab("harness-tab-room-ship");
  await waitFor(() => present('[data-testid="ship-get-in"]'), 15000, "ship room (stand the gunner down)");
  await standDownShipStation(gunnerStation);
  const fEmpty = await fits();
  check("serve: the Gunner stood down in the room — the fit post is empty", fEmpty?.ship?.gunnerId == null, `gunner=${fEmpty?.ship?.gunnerId}`);
  await tapTestId("ship-get-in");
  const seatedEmpty = await waitFor(async () => { const s = await seat(); return s && s.mode === "ship" ? s : null; }, 60000, "seated (empty gunner)");
  check("serve: GET IN seats him again", !!seatedEmpty);
  await tapTestId("ground-fire");
  await waitFor(async () => { const f2 = await fight(); return f2 && f2.members && f2.members.length > 0 ? f2 : null; }, 30000, "fight (empty gunner)");
  await tapTestId("shipfc-gunner-open");
  const gnUp2 = await waitFor(() => present('[data-testid="shipfc-gunner"]'), 15000, "gunner panel (empty)");
  check("serve: the Gunner panel stands (empty post)", !!gnUp2);
  await sleep(800);
  const emptyLine = await textOf('[data-testid="shipfc-gunner-post-empty"]');
  check("serve: the empty Gunner post reports plainly IN THE PANEL", !!emptyLine && emptyLine.includes("GUNNER POST IS EMPTY"), (emptyLine ?? "").slice(0, 70));
  await shot("ship-gunner-panel-empty");
  await tapTestId("shipfc-gunner-close").catch(() => {});
  // home: step out, close, room, leave, camp
  await tapTestId("veh-jump-out");
  await waitFor(async () => { const s = await seat(); return s && s.mode === "foot" ? s : null; }, 20000, "on foot (final)");
  const closeBtn4 = await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /Return|◀/.test(x.textContent + (x.getAttribute('aria-label') || ''))); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (closeBtn4) { await libTap(page, closeBtn4.x, closeBtn4.y); await sleep(1200); }
  await tapHarnessTab("harness-tab-room-ship");
  await waitFor(() => present('[data-testid="ship-get-in"]'), 15000, "ship room (final)");
  await tapTestId("room-leave-door");
  await sleep(800);
  check("ship room: leave returns to camp exactly", (await tabNow()) === "camp" && (await present('[data-testid="camp-stage"]')));

  // ==========================================================================
  // WATCHERS — THE HONEST HOLDING SKIN
  // ==========================================================================
  await page.send("Page.navigate", { url: `${BASE}/cockpit-harness.html#watchers` });
  const wCamp = await waitFor(() => present('[data-testid="camp-stage"]'), 30000, "watchers camp");
  check("watchers: the camp stage stands", !!wCamp);
  await sleep(1000);
  await tapTestId("camp-place-buggy");
  const wBuggy = await waitFor(() => present('[data-testid="buggy-get-in"]'), 20000, "watchers buggy room");
  check("watchers buggy room: entered from camp", !!wBuggy);
  await sleep(1200);
  check("watchers buggy room: the holding-skin plate STANDS (painting still owed)", await present('[data-testid="buggy-cockpit-holding-skin"]'));
  check("watchers buggy room: skin source is the holding family", (await ev(`document.querySelector('[data-skin-source]')?.getAttribute('data-skin-source')`)) === "race-family");
  check("watchers buggy room: her own 3D buggy still stands", await present('[data-testid="buggy-room-model"]'));
  check("watchers buggy room: crew stones + empty-gunner report stand", (await present('[data-testid="buggy-station-gunner"]')) && (await present('[data-testid="buggy-gunner-post-empty"]')));
  await shot("watchers-buggy-room-holding");
  await tapTestId("room-leave-door");
  await sleep(800);
  await tapTestId("camp-place-ship-cockpit");
  const wShip = await waitFor(() => present('[data-testid="ship-get-in"]'), 20000, "watchers ship room");
  check("watchers ship room: entered from camp", !!wShip);
  await sleep(1200);
  check("watchers ship room: the holding-skin plate STANDS", await present('[data-testid="ship-cockpit-holding-skin"]'));
  const wEmpty = await ev(`document.querySelectorAll('[data-testid^="ship-post-empty-"]').length`);
  check("watchers ship room: all four posts stand with their empty reports", wEmpty === 4, `reports=${wEmpty}`);
  await shot("watchers-ship-room-holding");

  const errors = ((await ev(`window.__errors`)) ?? []).filter((e) => !/WebSocket closed/.test(e));
  check("no page errors across the whole walk", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  // an abort must name itself — run 2 died silently in the finally
  console.log(`[walk] ABORTED: ${e?.stack ?? String(e)}`);
} finally {
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n[walk] ${results.length - failed}/${results.length} checks passed`);
  for (const r of results.filter((r) => !r.ok)) console.log(`[walk] FAILED: ${r.name} — ${r.detail}`);
  try { chromeProc.kill(); } catch {}
  vite.kill();
  process.exit(failed ? 1 : 0);
}
