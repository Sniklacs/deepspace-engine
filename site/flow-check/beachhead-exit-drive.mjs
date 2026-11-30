// TARGETED DRIVE — THE EXIT DOOR ON THE OTHER TWO GROUNDS
// (NO DEATH-DODGE, owner Nov 6 2026; exit-door build 6199ae2).
// flow-check/exit-door-drive.mjs proved the mechanism 7/7 twice on
// the HOME ground. This drive closes the checkpoint's named seam
// (§8): the BEACHHEAD ground and the SUB-COLONY ground exits were
// unit-pinned but never driven. Same laws, two more hosts:
//
//   B1 beachhead spawn truth — no ground-exit in the DOM; the door
//      prompt stands at spawn; the ▯ glyph plots at the door.
//   B2 beachhead no-leave mid-field — Escape / radar glass tap /
//      the BeachheadPage stage ◀ Return each ANSWER with the gate
//      line and the ground stands; the hot-switch mini carries the
//      door glyph and its tap restores, never leaves.
//   B3 beachhead the walk under fire — the ground's own First fight
//      is live here (fps-fight-check's ground): damage lands the
//      whole way home, the overlay closes ONLY at the step through,
//      landing back on the wide view; the stage Return — gated
//      while he stood — then closes the page (the gate released).
//   B4 beachhead death at the doorstep — exits attempted AT the
//      door under fire (none leaves; the step untapped), then he
//      stands exposed and FALLS: the Fall ejects him to the
//      beachhead down-report. The death is counted the game's way.
//   S0 sub-colony staging — the subcolony-defense-drive's road:
//      husk staged into the save, claimed (engine verb fallback),
//      setup time-travelled, the Cradle's Go door stands.
//   S1 sub-colony spawn truth — same assertions on the section
//      page's ground.
//   S2 sub-colony no-leave mid-field — Escape / glass / the
//      section page's own Return (subcolony-section-return, the
//      widest dodge of the three hosts) all answer, none leaves.
//   S3 sub-colony the step — walk home, step through: the section
//      page CLOSES (its onExit is the page's close) and the Cradle
//      list stands again. The leave completes only at the step.
//   S4 sub-colony under fire — IF this ground hosts the live hero
//      fight (the First fight door stands in GroundView whenever
//      the phase is idle — the probe arbitrates): join, soak, both
//      exits refuse mid-fight, damage lands on the walk home, the
//      page closes only at the step. If the door does not stand,
//      the leg records NOT VERIFIED with the DOM + probe evidence
//      — never faked.
//   S5 sub-colony fall — the down-report STANDS (subcolony-down-
//      report crew, off c8d92f1): join, stand exposed, fall; the
//      Fall's eject must stand subcolony-down-report over the
//      section page (the page itself does NOT close — before the
//      fix it closed silently); drop back in re-enters the ground
//      at the door; a second fall's dismiss closes the page home.
//
// Choreography is the exit-door drive's, reused wherever honest:
// arrow-key turns at the measured 0.57 rad/s, the stall-detecting
// navigator, the fight joined by aimed fire (the patrol holds its
// fire for a hero who has not joined), position read from the
// probe every cycle — ground covered, not speed.
//
// RE-RUN (subcolony-page-framing crew, off edf95b2): S2's Return
// attempt is now preceded by an elementFromPoint probe (the §10
// conviction, re-measured), and the S3/S4 walks home ride the
// WAYPOINT WALKER (planWaypoints/walkRouteHome): a Dijkstra route
// over the scene's own collision boxes, rounding buildings by
// their corners the way a player does — the straight-bearing
// navigator stalled mid-face at 11.56 m / 10.30 m on this scene
// (checkpoint §10). B legs run as the spot regression.
//
// RE-RUN (subcolony-down-report crew, off c8d92f1): the section
// page now STANDS the Fall's down-report (it discarded the
// payload before — §11's seam). S4's view-loss arbitration reads
// the standing report FIRST, the way B3's loop reads its host's:
// a fall on this host is now SIGNED. S5 (new) proves the report
// itself — stands, drop back in, dismiss home. S5's fall took
// three soak shapes to earn honestly (silent stand: never fell;
// still stand: LOS plateau behind the bunker; trade-to-first-
// blood + shadowing soak: drained to 0.101 as the clock died) —
// the banked shape TRADES DEEP (to hp ≤ 0.35, Fight-again on a
// won round) before the shadowing soak. Run 3 also convicted the
// ground-anchored panel's dismiss as FAB-covered on this host;
// the panel now anchors to the page top and run 5 grades that.
//
// Run: cd site && FLOW_CDP_PORT=9719 FLOW_BIND_IP=127.0.0.13 NO_PROXY=127.0.0.1,127.0.0.13,localhost bun flow-check/beachhead-exit-drive.mjs
// Ports are this crew's own (FLOW_PORT 4749 · CDP 9719 · bind
// 127.0.0.13); only this script's own PIDs are killed. Frames land
// in the exit-door deliverables folder as beachhead-*/subcolony-*.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile, readdir, stat } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/exit-door-drive-2026-11-07";
const PORT = Number(process.env.FLOW_PORT || 4749);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
// The claim verb (imported in-process at S0) reads the world from
// process.env (world-config.ts) — the drive process must carry the
// same world env it builds and serves, or the planet-lock check
// grades the staged husk against the watchers-beta default and
// refuses it (run 1's S0 refusal: harness, not product).
Object.assign(process.env, WORLD_ENV);
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-beachexit";
const W = 412, H = 915;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(13)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    if (r?.status === "FAIL") { try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {} }
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const notVerified = (note) => ({ status: "NOT VERIFIED", note });

const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 200) };
})()`);
const hitScrolled = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
const tapTestId = async (id) => { const el = await hitScrolled(id); if (!el || el.covered) return false; await tap(page, el.x, el.y).catch(() => {}); return true; };
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[bexit] waitFor TIMEOUT: ${label}`);
  return null;
}
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await testIdPresent(id)) return true;
    await sleep(2000);
  }
  return false;
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const VK = { KeyW: 87, KeyS: 83, Escape: 27, ArrowLeft: 37, ArrowRight: 39 };
const KEYNAME = { KeyW: "w", KeyS: "s", Escape: "Escape", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const keyTap = async (code) => { await keyDown(code); await sleep(120); await keyUp(code); };
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));

// The ground probe: the ground canvas carries __ground (pose/fight/scene).
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const fight = () => probe(`g.fight()`);
const doorAt = () => probe(`({ x: g.scene.door.x, z: g.scene.door.z })`);
const doorDist = async () => {
  const p = await pose(); const d = await doorAt();
  if (!p || !d) return null;
  return Math.hypot(d.x - p.x, d.z - p.z);
};
const doorGlyph = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="ground-radar-door"]');
  if (!el) return null;
  return { x: Number(el.getAttribute('data-disc-x')), y: Number(el.getAttribute('data-disc-y')) };
})()`).catch(() => null);
// SCENE TRUTH for the walk home: the probe hands over the scene's
// own collision boxes (id/kind/center/half-extents). A walker that
// rounds a building routes by these — the same solids the player
// sees — never by guessing.
const sceneBoxes = () => probe(`g.scene.boxes.map(b => ({ id: b.id, kind: b.kind, cx: b.cx, cz: b.cz, hw: b.hw, hd: b.hd }))`);
const dumpScene = async (tag) => {
  const boxes = await sceneBoxes().catch(() => null);
  const dr = await doorAt().catch(() => null);
  const p = await pose().catch(() => null);
  console.log(`[bexit] scene dump (${tag}): door=${JSON.stringify(dr)} pose=${JSON.stringify(p)} boxes=${JSON.stringify(boxes)}`);
  return boxes;
};
const nearestBox = (boxes, x, z) => {
  if (!boxes) return null;
  let best = null;
  for (const b of boxes) {
    const dx = Math.max(0, Math.abs(x - b.cx) - b.hw);
    const dz = Math.max(0, Math.abs(z - b.cz) - b.hd);
    const d = Math.hypot(dx, dz);
    if (!best || d < best.d) best = { id: b.id, kind: b.kind, cx: b.cx, cz: b.cz, hw: b.hw, hd: b.hd, d: Math.round(d * 100) / 100 };
  }
  return best;
};
let lastTrail = [];
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
// Turn onto a target point, then hold W. The turn rides the ARROW
// KEYS (measured 0.57 rad/s on the probe, deterministic, and
// independent of whatever window stands on the glass). Position is
// read from the probe every cycle — ground covered, not speed.
const TURN_RATE = 0.57; // rad/s, measured on the probe (exit-door diag 5)
async function turnToward(tx, tz) {
  const p = await pose();
  if (!p) return false;
  const dyaw = wrapA(Math.atan2(tx - p.x, tz - p.z) - p.yaw);
  if (Math.abs(dyaw) > 0.06) {
    const code = dyaw > 0 ? "ArrowRight" : "ArrowLeft";
    const ms = Math.min(1500, Math.max(120, Math.round((Math.abs(dyaw) / TURN_RATE) * 1000)));
    await keyHold(code, ms);
    await sleep(120);
  }
  return true;
}
async function steerToward(tx, tz, holdMs = 650) {
  if (!(await turnToward(tx, tz))) return false;
  await keyHold("KeyW", holdMs);
  await sleep(150);
  return true;
}
// JOINING THE FIGHT: the patrol holds at ~12 m and never fires at a
// hero who has not joined the battle — the taught fight's law
// (nobody fires until the player's first order, Nov 6 2026). Aim at
// the nearest foe with measured turns and hold the fire pad; the
// return fire is what "under fire" means.
async function aimAtNearest() {
  for (let i = 0; i < 5; i++) {
    const f = await fight();
    if (!f) return false;
    const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
    if (!alive.length) return false;
    const target = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
    const p = await pose();
    if (!p) return false;
    const dyaw = wrapA(Math.atan2(target.x - p.x, target.z - p.z) - p.yaw);
    if (Math.abs(dyaw) < 0.05) return true;
    await turnToward(target.x, target.z);
  }
  return true;
}
const holdFire = async (ms) => {
  const pad = await byTestId("ground-fire");
  if (!pad) return false;
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pad.x, y: pad.y, id: 7 }] });
  await sleep(ms);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  return true;
};
// THE NAVIGATOR (exit-door diag 4): steer at the target; when
// progress stalls (three cycles without closing), commit to ONE
// detour heading ~54° off the target line and hold it for 16 m of
// ground before re-aiming — never oscillating, never grinding a
// wall. The central bunker stands on the spawn line of every
// ground this builder makes; a player walks AROUND it.
const makeNav = () => {
  let detour = null, stalls = 0, lastD = null, side = 1;
  return async (tx, tz, holdMs = 900) => {
    const p = await pose();
    if (!p) return null;
    const d = Math.hypot(tx - p.x, tz - p.z);
    if (detour && Math.hypot(p.x - detour.fx, p.z - detour.fz) >= 16) detour = null;
    if (detour) { await steerToward(detour.x, detour.z, holdMs); return d; }
    if (lastD !== null && d >= lastD - 0.3) stalls += 1; else stalls = 0;
    lastD = d;
    if (stalls >= 3 && d > 6) {
      const ang = side * 0.95; side = -side;
      const ux = (tx - p.x) / (d || 1), uz = (tz - p.z) / (d || 1);
      const c = Math.cos(ang), s = Math.sin(ang);
      detour = { x: p.x + (ux * c - uz * s) * 40, z: p.z + (ux * s + uz * c) * 40, fx: p.x, fz: p.z };
      stalls = 0; lastD = null;
      await steerToward(detour.x, detour.z, holdMs);
      return d;
    }
    await steerToward(tx, tz, holdMs);
    return d;
  };
};
const walkOutTo = async (targetDist, maxCycles = 80) => {
  // Walk AWAY from the door along the spawn line's bearing, around
  // whatever stands on it, until the door is targetDist behind him.
  const nav = makeNav();
  const p0 = await pose(); const dr0 = await doorAt();
  if (!p0 || !dr0) return null;
  const d0 = Math.hypot(p0.x - dr0.x, p0.z - dr0.z) || 1;
  const ax = dr0.x + ((p0.x - dr0.x) / d0) * (targetDist + 25);
  const az = dr0.z + ((p0.z - dr0.z) / d0) * (targetDist + 25);
  for (let i = 0; i < maxCycles; i++) {
    const d = await doorDist();
    if (d !== null && d >= targetDist) return d;
    await nav(ax, az, 1000);
  }
  return doorDist();
};
const walkHomeToDoor = async (maxCycles = 70) => {
  // Walk back to the door until the step prompt can stand (≤3 m).
  const nav = makeNav();
  const dr = await doorAt();
  if (!dr) return null;
  lastTrail = [];
  for (let i = 0; i < maxCycles; i++) {
    const d = await doorDist();
    const p = await pose();
    if (p) lastTrail.push({ x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, d: d === null ? null : Math.round(d * 100) / 100 });
    if (d !== null && d <= 3.2) return d;
    await nav(dr.x, dr.z, 900);
  }
  return doorDist();
};
// THE WAYPOINT WALKER (subcolony-page-framing crew): the straight-
// bearing navigator stalls mid-face on this scene's geometry (S3
// twice: 11.56 m / 10.30 m out). A player walks AROUND a building:
// plan a route over the scene's own collision boxes — nodes are the
// hero, the door, and every inflated box corner; an edge stands
// where the segment never enters a box's open inflated rect
// (grazing a face at the margin is allowed — the margin keeps the
// body off the true box); Dijkstra picks the shortest honest route.
// The command center is never a blocker: the door is ON its face
// and the atDoor range grades the last meters. If no route reaches
// the target, walk the route to the node nearest it and plain-nav
// the rest — and the trail says so.
const ROUTE_MARGIN = 1.6;
const segEntersBox = (x1, z1, x2, z2, b, m) => {
  const minx = b.cx - b.hw - m, maxx = b.cx + b.hw + m;
  const minz = b.cz - b.hd - m, maxz = b.cz + b.hd + m;
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dz = z2 - z1;
  if (Math.abs(dx) < 1e-9) { if (x1 <= minx || x1 >= maxx) return false; }
  else {
    let ta = (minx - x1) / dx, tb = (maxx - x1) / dx;
    if (ta > tb) { const q = ta; ta = tb; tb = q; }
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
  }
  if (Math.abs(dz) < 1e-9) { if (z1 <= minz || z1 >= maxz) return false; }
  else {
    let ta = (minz - z1) / dz, tb = (maxz - z1) / dz;
    if (ta > tb) { const q = ta; ta = tb; tb = q; }
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
  }
  return t0 < t1 - 1e-6;
};
const planWaypoints = async (tx, tz) => {
  const p = await pose();
  const boxes = await sceneBoxes().catch(() => null);
  if (!p) return null;
  if (!boxes) return [{ x: tx, z: tz }];
  const blockers = boxes.filter((b) => b.kind !== "command");
  const insideAny = (x, z, m) => blockers.some((b) => Math.abs(x - b.cx) < b.hw + m && Math.abs(z - b.cz) < b.hd + m);
  const nodes = [{ x: p.x, z: p.z }, { x: tx, z: tz }];
  for (const b of blockers) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = b.cx + sx * (b.hw + ROUTE_MARGIN), cz = b.cz + sz * (b.hd + ROUTE_MARGIN);
      if (!insideAny(cx, cz, 0.05)) nodes.push({ x: cx, z: cz });
    }
  }
  const n = nodes.length;
  const clear = (a, b) => !blockers.some((bx) => segEntersBox(a.x, a.z, b.x, b.z, bx, ROUTE_MARGIN - 0.05));
  const dist = new Array(n).fill(Infinity); dist[0] = 0;
  const prev = new Array(n).fill(-1); const done = new Array(n).fill(false);
  for (let it = 0; it < n; it++) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0) break;
    done[u] = true;
    if (u === 1) break;
    for (let v = 0; v < n; v++) {
      if (v === u || done[v]) continue;
      const w = Math.hypot(nodes[v].x - nodes[u].x, nodes[v].z - nodes[u].z);
      if (dist[u] + w < dist[v] && clear(nodes[u], nodes[v])) { dist[v] = dist[u] + w; prev[v] = u; }
    }
  }
  let target = 1;
  if (!isFinite(dist[1])) {
    // No clear route all the way: aim for the reachable node
    // nearest the target and let the plain nav finish the leg.
    let bd = Infinity;
    for (let i = 2; i < n; i++) {
      if (!isFinite(dist[i])) continue;
      const d = Math.hypot(nodes[i].x - tx, nodes[i].z - tz);
      if (d < bd) { bd = d; target = i; }
    }
    if (target === 1) return [{ x: tx, z: tz }];
  }
  const path = [];
  for (let u = target; u > 0; u = prev[u]) path.push(nodes[u]);
  path.reverse();
  if (target !== 1) path.push({ x: tx, z: tz });
  return path;
};
const walkRouteHome = async (maxCyclesPerLeg = 60) => {
  // Walk the planned route home; returns the final door distance.
  const dr = await doorAt();
  if (!dr) return null;
  const wps = await planWaypoints(dr.x, dr.z);
  if (!wps) return null;
  console.log(`[bexit] route home via ${wps.length} waypoint(s): ${JSON.stringify(wps.map((w) => ({ x: Math.round(w.x * 10) / 10, z: Math.round(w.z * 10) / 10 })))}`);
  lastTrail = [];
  for (const wp of wps) {
    const nav = makeNav();
    const isDoor = wp.x === dr.x && wp.z === dr.z;
    for (let i = 0; i < maxCyclesPerLeg; i++) {
      const d = await doorDist();
      const p = await pose();
      if (p) lastTrail.push({ x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, d: d === null ? null : Math.round(d * 100) / 100 });
      if (d !== null && d <= 3.2) return d;
      if (!isDoor && p && Math.hypot(wp.x - p.x, wp.z - p.z) <= 2.0) break;
      await nav(wp.x, wp.z, 900);
    }
  }
  return doorDist();
};

// THE LATE CARDS: the Cradle walkthrough can fire LATE over the
// ground and cover the glass; the Adjutant's appointment card can
// follow it. Walk the one through by its own next button and take
// the other whenever either stands, before any leg grades the
// ground beneath. (Exit-door drive's helper, unchanged.)
const clearCards = async () => {
  for (let i = 0; i < 14; i++) {
    const card = await byTestId("walkthrough-card").catch(() => null);
    if (!card) break;
    const next = await hitScrolled("walk-next").catch(() => null);
    if (next && !next.covered) await tap(page, next.x, next.y);
    else await sleep(900);
    await sleep(700);
  }
  const appt = await byTestId("adjutant-appointment").catch(() => null);
  if (appt) {
    await tapTestId("adjutant-appoint");
    await sleep(1200);
  }
};
// The FIRST VISIT card (fps-fight-check's dismissal) — floats over
// shell surfaces, not the ground.
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
const gateVisible = async () => !!(await byTestId("ground-door-gate").catch(() => null));
// The BeachheadPage stage chrome's ◀ Return — the page header's
// first button (the exit-door drive's selector, this host's page).
const tapBeachheadStageReturn = async () => {
  const pt = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="beachhead-page"] header button');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!pt) return false;
  await tap(page, pt.x, pt.y).catch(() => {});
  return true;
};
// Ensure the full radar disc stands before a glass-tap leg (the
// hot switch may have shrunk it to the chip).
const ensureFullDisc = async () => {
  if (await byTestId("ground-radar-disc")) return true;
  const chip = await byTestId("ground-radar-chip");
  if (chip && !chip.covered) { await tap(page, chip.x, chip.y); await sleep(900); }
  if (await byTestId("ground-radar-disc")) return true;
  const mini = await byTestId("ground-radar-mini");
  if (mini && !mini.covered) { await tap(page, mini.x, mini.y); await sleep(900); }
  return !!(await byTestId("ground-radar-disc"));
};

// ---------- save staging (the subcolony drive's time machine) ----
const SAVES_DIR = `${SITE_DIR}data/saves`;
let saveFile = null;
async function findSave() {
  const files = (await readdir(SAVES_DIR)).filter((f) => f.endsWith(".json"));
  let best = null, bestT = 0;
  for (const f of files) {
    const s = await stat(`${SAVES_DIR}/${f}`);
    if (s.mtimeMs > bestT) { bestT = s.mtimeMs; best = `${SAVES_DIR}/${f}`; }
  }
  saveFile = best;
  return saveFile;
}
async function readGame() {
  const raw = JSON.parse(await readFile(saveFile, "utf8"));
  const gid = raw.activeGameId;
  return { raw, gid, game: raw.games[gid] };
}
async function stageGame(mut) {
  const { raw, gid } = await readGame();
  mut(raw.games[gid]);
  await writeFile(saveFile, JSON.stringify(raw, null, 2), "utf8");
}
const subKeyOf = async () => {
  const { game } = await readGame();
  const wm = game.worldMap;
  const k = Object.keys(wm?.known ?? {}).find((key) => wm.known[key].id === "husk-drive-1");
  return k ?? null;
};

// ---------- boot (house pattern; this crew's ports only) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[bexit] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[bexit] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[bexit] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[bexit] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "BeachExitCrew" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck (hydration kept resetting them)");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button after filling the form");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
      await sleep(1500);
      pts = await planetPts();
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      await tap(page, pick.x, pick.y);
      await sleep(2800);
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    }
    t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Beach Exit Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.5 — settle the colony (the exit-door road) ----
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const closeBtn = await hitScrolled("battle-scene-close").catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    if (!closeBtn.covered) await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await byTestId("battle-scene-close").catch(() => null);
    if (!still) sceneGone = true;
  }
  return sceneGone;
};
const enterColonyTab = async () => {
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
};
const hasBottomNav = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
await step("0.5", "settle: battle left, shell steady", async () => {
  if (!(await waitFor(() => hasBottomNav(), 90000, "game shell"))) return fail("the game shell never stood after founding");
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  if (!(await waitFor(() => hasBottomNav(), 60000, "shell after reload"))) return fail("the shell never re-stood after the reload");
  await sleep(3000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  return pass("battle left twice around a reload; shell settled");
});

// ---------- the road onto the beachhead ground ---------------------
const gotoBeachheadPage = async () => {
  if (await testIdPresent("beachhead-page")) return true;
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if (await testIdPresent("beachhead-page")) { await dismissCard(); return true; }
  }
  return false;
};
const gotoBeachheadGround = async () => {
  if (await byTestId("ground-view")) return true;
  if (!(await gotoBeachheadPage())) return false;
  if (!(await tapTestId("beachhead-take-ground"))) return false;
  const gv = await waitFor(() => byTestId("ground-view"), 40000, "beachhead ground view");
  if (!gv) return false;
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt && !gotIt.disabled) { await tap(page, gotIt.x, gotIt.y); await sleep(700); }
  await clearCards();
  return true;
};
// The feedback card ("This is the first world — tell us what
// broke") re-stands on every fresh page load and floats over the
// collage's center — dismiss it by its own Got it before tapping
// anything beneath it (run 2's S0: it stood over the fail frame).
const dismissFeedback = async () => {
  const got = await findBtn("Got it", true).catch(() => null);
  if (got && !got.disabled) { await tap(page, got.x, got.y); await sleep(700); }
};
// The Colony business toggle, tapped the diag-proven way: center-
// scroll it, then verify the tap point is the toggle ITSELF before
// tapping. The collage crowds this corner (the home-ground door
// below, the feedback card above): a blind tap at a 'nearest'-
// scroll rect opened the home ground in run 2 — the fail frame
// shows the ground standing where the Cradle list should be.
const tapBizDoor = async () => {
  const pt = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button, [role="button"]')].find(x => x.offsetParent && /Colony business/i.test(x.textContent || ''));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    if (!(top === b || b.contains(top))) return { covered: true };
    return { x: cx, y: cy };
  })()`).catch(() => null);
  if (!pt || pt.covered) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
// The Adjutant's APPOINTMENT card ("One duty remains — post me"):
// it stands over the collage's lower half, exactly where the
// Colony business toggle lives, and tapBizDoor's covered check
// rightly refuses to tap through it (run 3's S0 fail frame: the
// card standing, the toggle beneath it, the poll starving). The
// game's own answer is the appointment itself (the exit-door
// drive's clearCards does the same on the ground).
const dismissAppointment = async () => {
  const appt = await byTestId("adjutant-appointment").catch(() => null);
  if (appt) {
    await tapTestId("adjutant-appoint");
    await sleep(1200);
  }
};
// The Cradle road for the sub-colony journey (subcolony drive's
// reachCradle, adapted): battle left by its own close, Adjutant's
// meet answered, the colony tab open on its business panels.
const reachCradle = async () => {
  await dismissCard();
  await dismissFeedback();
  for (let i = 0; i < 8; i++) {
    const close = await byTestId("battle-scene-close").catch(() => null);
    if (!close) break;
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(600); }
    if (!close.covered) await tap(page, close.x, close.y);
    await sleep(1500);
  }
  await dismissCard();
  for (let i = 0; i < 4; i++) {
    const meet = await byTestId("adjutant-meet").catch(() => null);
    if (!meet) break;
    await tapTestId("adjutant-meet-next").catch(() => false);
    await sleep(700);
    await tapTestId("adjutant-meet-done").catch(() => false);
    await sleep(1000);
  }
  if (!(await tapTestId("nav-colony"))) {
    const cradle = (await findBtn("Cradle", true).catch(() => null)) || (await findBtn(/Cradle/i).catch(() => null));
    if (cradle) { await tap(page, cradle.x, cradle.y); }
  }
  await sleep(1500);
  await dismissCard();
  await dismissFeedback();
  await dismissAppointment();
  for (let i = 0; i < 4; i++) {
    if (await evaluate(page, `!!document.querySelector('[data-testid="cradle-subcolonies"]')`).catch(() => false)) break;
    await dismissAppointment();
    // A stray tap can open the home ground off this collage (run
    // 2): come back out through its own door before trying again —
    // the prompt stands at spawn, and the step is the game's road.
    if (await testIdPresent("home-ground-page")) {
      await tapTestId("ground-door-step");
      await sleep(1800);
      continue;
    }
    await tapBizDoor();
    await sleep(1800);
  }
  await dismissCard();
};

// ---------- B1 — beachhead spawn truth ------------------------------
await step("B1", "beachhead spawn: no exit button; the door prompt stands; the glyph plots at the door", async () => {
  if (!(await gotoBeachheadGround())) return fail("the beachhead ground never stood");
  await sleep(1500);
  const exitEls = await evaluate(page, `[...document.querySelectorAll('[data-testid="ground-exit"]')].length`).catch(() => -1);
  if (exitEls !== 0) return fail(`ground-exit still in the DOM (${exitEls})`);
  const prompt = await byTestId("ground-door-step");
  if (!prompt) return fail("the step-through prompt does not stand at spawn (he enters through the door)");
  if (prompt.covered) return fail("the step-through prompt stands but is covered");
  const d = await doorDist();
  if (d === null || d > 3.5) return fail(`spawn is not at the door (probe dist ${d})`);
  const g = await doorGlyph();
  if (!g) return fail("no door glyph on the radar at spawn");
  const r = Math.hypot(g.x, g.y);
  if (r > 0.05) return fail(`the glyph should plot ~center at spawn (he stands at the door); radius ${r.toFixed(3)}`);
  await screenshot(page, `${SHOTS}/beachhead-spawn-door-prompt.png`);
  return pass(`no ground-exit in DOM; prompt offered at spawn (dist ${d.toFixed(1)} m); glyph radius ${r.toFixed(3)}`);
});

// ---------- B2 — beachhead no-leave, from mid-field -----------------
await step("B2", "beachhead mid-field: Escape / glass tap / stage Return all answer, none leaves; the mini carries the door", async () => {
  // The glyph's scale is THIS scene's rim (the farthest beachhead
  // corner — ground-radar-disc.ts): radius = doorDist / rimM, and
  // this front's rim (~360 m) is wider than the home ground's
  // (~290 m), so the exit-door drive's absolute 0.15 floor is a
  // home-calibrated number, not a truth (run 1 read a true 0.125).
  // The honest check is relative: the radius must grow ≥10× from
  // its own spawn plot (a stuck glyph reads ~0.006 forever).
  const gSpawn = await doorGlyph();
  if (!gSpawn) return fail("no door glyph at spawn to scale from");
  const rSpawn = Math.hypot(gSpawn.x, gSpawn.y);
  const d0 = await walkOutTo(45);
  if (d0 === null || d0 < 40) return fail(`could not walk out to mid-field (dist ${d0})`);
  const gFar = await doorGlyph();
  if (!gFar) return fail("the door glyph vanished at range");
  const rFar = Math.hypot(gFar.x, gFar.y);
  if (rFar < Math.max(0.08, 10 * rSpawn)) return fail(`the glyph did not move out with distance (radius ${rFar.toFixed(3)} vs spawn ${rSpawn.toFixed(3)})`);
  if (gFar.y > -0.05) return fail(`the door is north (rear) of the hero — the glyph should plot up the glass (y ${gFar.y.toFixed(3)})`);
  const stands = async () => (await testIdPresent("ground-view")) && (await testIdPresent("beachhead-page"));
  const tries = [];
  await keyTap("Escape");
  await sleep(900);
  tries.push(`Escape: gate=${await gateVisible()} ground=${await stands()}`);
  if (!(await ensureFullDisc())) return fail("the radar glass does not stand mid-field");
  const glass = await byTestId("ground-radar-disc");
  if (!glass.covered) await tap(page, glass.x, glass.y);
  await sleep(900);
  tries.push(`glass: gate=${await gateVisible()} ground=${await stands()}`);
  if (!(await tapBeachheadStageReturn())) return fail("the beachhead stage Return button was not found");
  await sleep(900);
  tries.push(`stage Return: gate=${await gateVisible()} ground=${await stands()}`);
  for (const t of tries) if (!/gate=true ground=true/.test(t)) return fail(`a former exit left or failed to answer — ${tries.join(" · ")}`);
  await screenshot(page, `${SHOTS}/beachhead-no-leave-midfield.png`);
  // THE HOT SWITCH — H hides the chrome; the mini keeps the door.
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "h", code: "KeyH", windowsVirtualKeyCode: 72 }).catch(() => {});
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "h", code: "KeyH", windowsVirtualKeyCode: 72 }).catch(() => {});
  await sleep(1200);
  const mini = await byTestId("ground-radar-mini");
  if (!mini) return fail("the hot switch's mini radar does not stand");
  const miniDoor = await evaluate(page, `(() => {
    const m = document.querySelector('[data-testid="ground-radar-mini"]');
    return !!(m && m.querySelector('[data-testid="ground-radar-door"]'));
  })()`).catch(() => false);
  if (!miniDoor) return fail("the mini radar carries no door glyph");
  await screenshot(page, `${SHOTS}/beachhead-mini-door-glyph.png`);
  if (!mini.covered) await tap(page, mini.x, mini.y);
  await sleep(1000);
  if (!(await testIdPresent("ground-view"))) return fail("the mini tap LEFT the ground — the hot switch must never exit");
  const back = await byTestId("ground-radar-disc");
  if (!back) return fail("the mini tap did not restore the HUD");
  return pass(`walked out ${d0.toFixed(0)} m; glyph radius ${rFar.toFixed(3)} up-glass (spawn ${rSpawn.toFixed(3)}; implied rim ${(d0 / rFar).toFixed(0)} m — this front's own scale); ${tries.join(" · ")}; mini carries the door and restores`);
});

// ---------- B3 — beachhead: the walk under fire ----------------------
await step("B3", "beachhead walk: damage lands the whole way home; the step is the only leave; the gate then releases the page", async () => {
  // Fight the last stretch, not the whole field (exit-door run 6's
  // education): come back to ~24 m from the door first; the fight
  // starts there, and the walk home is the fight's last stretch.
  {
    const navBack = makeNav();
    const dr0 = await doorAt();
    for (let i = 0; i < 60; i++) {
      const d = await doorDist();
      if (d !== null && d <= 26) break;
      if (!dr0) break;
      await navBack(dr0.x, dr0.z, 900);
    }
  }
  const startBtn = await hitScrolled("ground-fight-start");
  if (!startBtn) return fail("no fight-start door on the beachhead ground");
  if (startBtn.covered) return fail("the fight-start door stands but is covered — the ground is not clear to grade");
  await tap(page, startBtn.x, startBtn.y);
  let hp = 1;
  const t0 = Date.now();
  const nav = makeNav();
  while (Date.now() - t0 < 60000) {
    const f = await fight();
    if (!f) { await sleep(700); continue; }
    const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
    if (!alive.length) break;
    const near = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
    if (near.dist <= 30) break;
    const dd = await doorDist();
    if (dd !== null && dd > 34) { await sleep(800); continue; }
    await nav(near.x, near.z, 700);
  }
  while (Date.now() - t0 < 105000) {
    const f = await fight();
    if (!f) { await sleep(700); continue; }
    if (f.phase === "won") return fail("the hero won the first fight outright — the walk home cannot be graded under fire this run");
    if (f.heroHp01 < 0.995) { hp = f.heroHp01; break; }
    await aimAtNearest();
    await holdFire(600);
    await sleep(250);
  }
  if (hp >= 0.995) return fail("no return fire landed after joining the fight — the walk cannot be graded under fire");
  // under fire, mid-field: Escape still does not leave
  await keyTap("Escape");
  await sleep(700);
  if (!(await testIdPresent("ground-view"))) return fail("Escape left the beachhead ground under fire");
  const hpWalkStart = (await fight())?.heroHp01 ?? hp;
  {
    const t1 = Date.now();
    while (Date.now() - t1 < 15000) {
      const f = await fight();
      if (!f) break;
      const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
      if (!alive.length) break;
      const near = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
      if (near.dist <= 24) break;
      await sleep(800);
    }
  }
  const dr = await doorAt();
  if (!dr) return fail("the probe lost the door");
  let minHp = hpWalkStart;
  let leftEarly = false;
  let stepped = false;
  let fellOnWalk = false;
  const navHome = makeNav();
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16 }).catch(() => {});
  for (let i = 0; i < 90 && !stepped; i++) {
    const fNow = await fight();
    if (fNow?.phase === "fallen") { fellOnWalk = true; break; }
    if (!(await testIdPresent("ground-view"))) {
      const rep = await waitFor(() => byTestId("beachhead-down-report"), 4000, "down-report after view loss");
      if (rep) fellOnWalk = true; else leftEarly = true;
      break;
    }
    const prompt = await byTestId("ground-door-step");
    if (prompt && !prompt.covered) {
      await screenshot(page, `${SHOTS}/beachhead-at-the-door-under-fire.png`);
      const tapped = await tapTestId("ground-door-step");
      if (!tapped) return fail("the door prompt stood but the tap did not take");
      stepped = true;
      break;
    }
    await navHome(dr.x, dr.z, 800);
    const f = await fight();
    if (f && f.heroHp01 < minHp) minHp = f.heroHp01;
  }
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16 }).catch(() => {});
  if (fellOnWalk) return fail(`he FELL on the walk home at hp 0 (min sampled ${minHp.toFixed(3)}) — the books closed on the ground, as the law demands; the leg's pacing outlasted his health`);
  if (leftEarly) return fail("the ground view closed mid-walk without the step and without a fall — a leave completed somewhere it must not");
  if (!stepped) return fail("never reached the door prompt in 90 nav cycles");
  const gone = await waitFor(async () => ((await testIdPresent("ground-view")) ? null : true), 12000, "ground overlay closes at the step");
  if (!gone) return fail("the step through did not close the ground overlay");
  if (!(await testIdPresent("beachhead-view"))) return fail("the wide view does not stand after the step — he should land back on the Helm's picture");
  if (!(await testIdPresent("beachhead-page"))) return fail("the beachhead page closed at the step — the step leaves the GROUND, not the stage");
  if (minHp >= hpWalkStart - 0.001) return fail(`no damage landed DURING the walk (hp ${hpWalkStart.toFixed(3)} → min ${minHp.toFixed(3)}) — the books must stay open until the step`);
  await screenshot(page, `${SHOTS}/beachhead-through-wide-view-stands.png`);
  // THE GATE RELEASES: with no ground standing, the stage Return
  // closes the page as it always did.
  if (!(await tapBeachheadStageReturn())) return fail("the stage Return was not found after the step");
  const pageGone = await waitFor(async () => ((await testIdPresent("beachhead-page")) ? null : true), 12000, "page closes once the gate releases");
  if (!pageGone) return fail("the stage Return still would not close the page after he stepped through — the gate never released");
  return pass(`soak hp ${hp.toFixed(3)}; walk hp ${hpWalkStart.toFixed(3)} → ${minHp.toFixed(3)} (damage on the walk); overlay closed only at the step, wide view stood, and the released Return then closed the page`);
});

// ---------- B4 — beachhead: death at the doorstep --------------------
await step("B4", "beachhead death: exits attempted at the door under fire; he falls where he stands; the Fall ejects", async () => {
  if (!(await gotoBeachheadGround())) return fail("could not re-enter the beachhead ground");
  await sleep(1200);
  await clearCards();
  let f = await fight();
  if (f?.phase === "won") {
    // A held session can resume a won fight on a fresh page mount:
    // deal a fresh squad by the panel's own door.
    if (!(await tapTestId("ground-fight-again"))) return fail("the fight stands won and no Fight-again door answers");
    await sleep(900);
    f = await fight();
  }
  if (!f || f.phase === "idle") {
    const startBtn = await hitScrolled("ground-fight-start");
    if (startBtn && !startBtn.covered) { await tap(page, startBtn.x, startBtn.y); await sleep(800); }
    f = await fight();
    if (!f) {
      await evaluate(page, `document.querySelector('[data-testid="ground-fight-start"]')?.click()`).catch(() => {});
      await sleep(1000);
      f = await fight();
    }
  }
  if (!f || (f.phase !== "fighting" && f.phase !== "fallen")) return fail(`the fight is not live on re-entry (phase ${f?.phase})`);
  // AT THE DOOR (spawn stands on it): every former exit answers,
  // none leaves — and the step prompt stands untapped the whole leg.
  const dDoor = await doorDist();
  await keyTap("Escape");
  await sleep(600);
  if (!(await testIdPresent("ground-view"))) return fail("Escape left from the doorstep");
  if (!(await tapBeachheadStageReturn())) return fail("the beachhead stage Return was not found");
  await sleep(600);
  if (!(await testIdPresent("ground-view"))) return fail("the stage Return left from the doorstep");
  // Stand EXPOSED in open ground (the exit-door L4 road: a fixed
  // point 26 m east / 62 m south of the door clears the central
  // bunker's shadow), join the trade, then hold still.
  const dr4 = await doorAt();
  if (!dr4) return fail("the probe lost the door");
  const nav4 = makeNav();
  const openPt = { x: dr4.x + 26, z: dr4.z - 62 };
  for (let i = 0; i < 80; i++) {
    const p = await pose();
    if (p && Math.hypot(openPt.x - p.x, openPt.z - p.z) <= 6) break;
    const fx = await fight();
    if (fx?.phase === "fallen") break;
    await nav4(openPt.x, openPt.z, 800);
  }
  {
    const tj = Date.now();
    while (Date.now() - tj < 75000) {
      const fx = await fight();
      if (!fx || fx.phase === "fallen" || fx.heroHp01 < 0.98) break;
      const alive = fx.members.filter((m) => m.state !== "dead" && m.state !== "dying");
      if (!alive.length) break;
      const near = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
      if (near.dist <= 38) { await aimAtNearest(); await holdFire(800); }
      await sleep(300);
    }
  }
  const t0 = Date.now();
  let phase = (await fight())?.phase;
  let ejected = false;
  while (Date.now() - t0 < 240000 && phase !== "fallen" && !ejected) {
    await sleep(2500);
    phase = (await fight())?.phase;
    if (phase === undefined && (await testIdPresent("beachhead-down-report"))) ejected = true;
    if (!(await testIdPresent("beachhead-page"))) break;
  }
  if (phase !== "fallen" && !ejected) return fail(`the hero never fell standing exposed (phase ${phase} after ${Math.round((Date.now() - t0) / 1000)}s)`);
  await screenshot(page, `${SHOTS}/beachhead-fallen-on-the-ground.png`);
  const report = await waitFor(() => byTestId("beachhead-down-report"), 20000, "beachhead down-report after the Fall");
  if (!report) return fail("the Fall did not eject to the beachhead down-report");
  if (await testIdPresent("ground-view")) return fail("the ground view still stands after the Fall's eject");
  if (!(await testIdPresent("beachhead-view"))) return fail("the wide view is not underneath after the eject");
  await screenshot(page, `${SHOTS}/beachhead-down-report.png`);
  return pass(`doorstep exits refused at ${dDoor !== null ? dDoor.toFixed(1) : "?"} m from the door; fell on the ground under fire; the Fall's own eject carried him to the beachhead down-report — the step was never tapped`);
});

// ---------- S0 — sub-colony staging (the subcolony drive's road) ----
await step("S0", "stage + claim a sub-colony; the Cradle's Go door stands", async () => {
  // Off the beachhead stage first: dismiss the down-report, then
  // the Return closes the page (no ground stands under it now).
  const dismiss = await byTestId("beachhead-down-dismiss").catch(() => null);
  if (dismiss && !dismiss.covered) { await tap(page, dismiss.x, dismiss.y); await sleep(800); }
  if (await testIdPresent("beachhead-page")) {
    await tapBeachheadStageReturn();
    await sleep(1500);
  }
  if (!(await findSave())) return fail(`no save file under ${SAVES_DIR}`);
  await stageGame((g) => {
    g.resources.supplies = 30000;
    const wm = g.worldMap ?? (g.worldMap = { version: 1, serverId: "draconians-world", home: { x: 500, y: 500 }, known: {}, raids: [], updatedAt: Date.now() });
    wm.known = wm.known ?? {};
    // colonyKey(serverId, colonyId) — the key is server-scoped.
    wm.known[`${wm.serverId ?? "draconians-world"}:husk-drive-1`] = {
      serverId: wm.serverId ?? "draconians-world",
      id: "husk-drive-1",
      x: 560, y: 470,
      status: "husk",
      ownerName: "Drive Husk",
      race: "draconians",
      lastScouted: Date.now(),
      discoveredAt: Date.now(),
    };
  });
  const key = await subKeyOf();
  if (!key) return fail("staged husk missing from the save");
  // The claim — the same engine verb the world-map UI calls (the
  // globe marker hunt is the subcolony drive's bonus attempt; the
  // verb is the claim either way).
  const { claimHusk } = await import("../src/game/subcolonies.ts");
  await stageGame((g) => {
    const r = claimHusk(g, key, Date.now());
    if (!r.ok) throw new Error(r.error || "claim refused");
  });
  // The 24h setup, time-travelled (the standard drive cheat for
  // day-long timers).
  await stageGame((g) => {
    const col = g.worldMap.known[key];
    col.subClaim.setupCompleteAt = Date.now() - 1000;
    col.subClaim.nextUpkeepDue = Date.now() + 24 * 3600_000;
  });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(60000);
  await sleep(3000);
  await reachCradle();
  let go = null;
  for (let i = 0; i < 12 && !go; i++) {
    go = await byTestId(`subcolony-go-${key}`);
    if (!go) {
      if (i === 5) await reachCradle();
      await sleep(2000);
    }
  }
  if (!go) return fail("the Go door never stood on the Cradle list within the poll window (the save's flip is graded separately — check the husk record before calling this product)");
  return pass(`sub claimed + setup complete; Go door stands for ${key}`);
});

const openSubcolonyGround = async () => {
  if (await testIdPresent("subcolony-section-page") && (await byTestId("ground-view"))) return true;
  const key = await subKeyOf();
  if (!key) return false;
  if (!(await waitTestId(`subcolony-go-${key}`, 25000))) return false;
  let pg = null;
  for (let attempt = 0; attempt < 3 && !pg; attempt++) {
    if (!(await tapTestId(`subcolony-go-${key}`))) return false;
    await sleep(3500);
    pg = await byTestId("subcolony-section-page");
  }
  if (!pg) return false;
  const gv = await waitFor(() => byTestId("ground-view"), 40000, "sub-colony ground view");
  if (!gv) return false;
  await clearCards();
  return true;
};

// ---------- S1 — sub-colony spawn truth ------------------------------
await step("S1", "sub-colony spawn: no exit button; the door prompt stands; the glyph plots at the door", async () => {
  if (!(await openSubcolonyGround())) return fail("the sub-colony ground never stood");
  await sleep(1500);
  const exitEls = await evaluate(page, `[...document.querySelectorAll('[data-testid="ground-exit"]')].length`).catch(() => -1);
  if (exitEls !== 0) return fail(`ground-exit still in the DOM (${exitEls})`);
  const prompt = await byTestId("ground-door-step");
  if (!prompt) return fail("the step-through prompt does not stand at spawn on the sub-colony ground");
  if (prompt.covered) return fail("the step-through prompt stands but is covered");
  const d = await doorDist();
  if (d === null || d > 3.5) return fail(`spawn is not at the door (probe dist ${d})`);
  const g = await doorGlyph();
  if (!g) return fail("no door glyph on the radar at spawn");
  const r = Math.hypot(g.x, g.y);
  if (r > 0.05) return fail(`the glyph should plot ~center at spawn (he stands at the door); radius ${r.toFixed(3)}`);
  await screenshot(page, `${SHOTS}/subcolony-spawn-door-prompt.png`);
  return pass(`no ground-exit in DOM; prompt offered at spawn (dist ${d.toFixed(1)} m); glyph radius ${r.toFixed(3)}`);
});

// ---------- S2 — sub-colony no-leave, from mid-field -----------------
await step("S2", "sub-colony mid-field: Escape / glass tap / section Return all answer, none leaves; the mini carries the door", async () => {
  // Same scene-relative glyph check as B2 (radius = dist / rimM on
  // THIS ground's rim; the absolute floor was home-calibrated).
  const gSpawn = await doorGlyph();
  if (!gSpawn) return fail("no door glyph at spawn to scale from");
  const rSpawn = Math.hypot(gSpawn.x, gSpawn.y);
  const d0 = await walkOutTo(45);
  if (d0 === null || d0 < 40) return fail(`could not walk out to mid-field (dist ${d0})`);
  const gFar = await doorGlyph();
  if (!gFar) return fail("the door glyph vanished at range");
  const rFar = Math.hypot(gFar.x, gFar.y);
  if (rFar < Math.max(0.08, 10 * rSpawn)) return fail(`the glyph did not move out with distance (radius ${rFar.toFixed(3)} vs spawn ${rSpawn.toFixed(3)})`);
  if (gFar.y > -0.05) return fail(`the door is north (rear) of the hero — the glyph should plot up the glass (y ${gFar.y.toFixed(3)})`);
  const stands = async () => (await testIdPresent("ground-view")) && (await testIdPresent("subcolony-section-page"));
  const tries = [];
  await keyTap("Escape");
  await sleep(900);
  tries.push(`Escape: gate=${await gateVisible()} ground=${await stands()}`);
  if (!(await ensureFullDisc())) return fail("the radar glass does not stand mid-field");
  const glass = await byTestId("ground-radar-disc");
  if (!glass.covered) await tap(page, glass.x, glass.y);
  await sleep(900);
  tries.push(`glass: gate=${await gateVisible()} ground=${await stands()}`);
  // THE FRAMING PROOF (subcolony-page-framing): before the fix the
  // Return's rect was {x:8, y:6, 44×44} and elementFromPoint at its
  // center returned the ribbon's identity button (checkpoint §10).
  // Print the same two facts now: rect + what a tap actually meets.
  const retProbe = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="subcolony-section-return"]');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { rect: { x: r.x, y: r.y, w: r.width, h: r.height }, hit: top ? (top.tagName + (top.getAttribute && top.getAttribute('data-testid') ? '#' + top.getAttribute('data-testid') : '')) : null, hitIsButton: top === b || b.contains(top) };
  })()`).catch(() => null);
  console.log(`[bexit] S2 Return probe: ${JSON.stringify(retProbe)}`);
  if (!retProbe || !retProbe.hitIsButton) return fail(`the section Return is still covered — elementFromPoint meets ${retProbe ? retProbe.hit : "nothing"} at rect ${JSON.stringify(retProbe?.rect)}`);
  if (!(await tapTestId("subcolony-section-return"))) return fail("the section page's Return (subcolony-section-return) was not tappable");
  await sleep(900);
  tries.push(`section Return: gate=${await gateVisible()} ground=${await stands()}`);
  for (const t of tries) if (!/gate=true ground=true/.test(t)) return fail(`a former exit left or failed to answer — ${tries.join(" · ")}`);
  await screenshot(page, `${SHOTS}/subcolony-no-leave-midfield.png`);
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "h", code: "KeyH", windowsVirtualKeyCode: 72 }).catch(() => {});
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "h", code: "KeyH", windowsVirtualKeyCode: 72 }).catch(() => {});
  await sleep(1200);
  const mini = await byTestId("ground-radar-mini");
  if (!mini) return fail("the hot switch's mini radar does not stand");
  const miniDoor = await evaluate(page, `(() => {
    const m = document.querySelector('[data-testid="ground-radar-mini"]');
    return !!(m && m.querySelector('[data-testid="ground-radar-door"]'));
  })()`).catch(() => false);
  if (!miniDoor) return fail("the mini radar carries no door glyph");
  await screenshot(page, `${SHOTS}/subcolony-mini-door-glyph.png`);
  if (!mini.covered) await tap(page, mini.x, mini.y);
  await sleep(1000);
  if (!(await testIdPresent("ground-view"))) return fail("the mini tap LEFT the ground — the hot switch must never exit");
  const back = await byTestId("ground-radar-disc");
  if (!back) return fail("the mini tap did not restore the HUD");
  return pass(`walked out ${d0.toFixed(0)} m; glyph radius ${rFar.toFixed(3)} up-glass (spawn ${rSpawn.toFixed(3)}; implied rim ${(d0 / rFar).toFixed(0)} m); ${tries.join(" · ")}; mini carries the door and restores`);
});

// ---------- S3 — sub-colony: the step closes the section page --------
await step("S3", "sub-colony step: the walk home ends at the door; the step closes the section page to the Cradle list", async () => {
  const boxes = await dumpScene("S3 start");
  const d = await walkRouteHome();
  if (d === null || d > 3.5) {
    const end = lastTrail[lastTrail.length - 1];
    const nb = end ? nearestBox(boxes, end.x, end.z) : null;
    console.log(`[bexit] S3 trail (${lastTrail.length} samples): ${JSON.stringify(lastTrail)}`);
    return fail(`could not walk back to the door (dist ${d}); trail end ${JSON.stringify(end)}; nearest box ${JSON.stringify(nb)}`);
  }
  const prompt = await byTestId("ground-door-step");
  if (!prompt) return fail("the step prompt does not stand at the door");
  if (prompt.covered) return fail("the step prompt stands at the door but is covered");
  await screenshot(page, `${SHOTS}/subcolony-at-the-door.png`);
  if (!(await tapTestId("ground-door-step"))) return fail("the door prompt stood but the tap did not take");
  const gone = await waitFor(async () => ((await testIdPresent("subcolony-section-page")) ? null : true), 12000, "section page closes at the step");
  if (!gone) return fail("the step through did not close the section page");
  if (await testIdPresent("ground-view")) return fail("the ground view still stands after the step");
  const key = await subKeyOf();
  const back = (key && (await byTestId(`subcolony-go-${key}`))) || (await byTestId("cradle-subcolonies"));
  if (!back) return fail("the Cradle sub-colony list does not stand after the step");
  await screenshot(page, `${SHOTS}/subcolony-through-cradle-list.png`);
  return pass(`walked home to ${d.toFixed(1)} m; the page closed only at the step; the Cradle list stands again`);
});

// ---------- S4 — sub-colony under fire (if the ground hosts it) ------
await step("S4", "sub-colony under fire: join, soak, exits refuse mid-fight, damage on the walk home, page closes only at the step", async () => {
  if (!(await openSubcolonyGround())) return fail("could not re-enter the sub-colony ground");
  await sleep(1200);
  // THE ARBITER: does this ground host the live hero fight? The
  // First fight door stands in GroundView whenever the phase is
  // idle; the probe reads the fight book directly. Both are
  // evidence — if neither stands, the leg is NOT VERIFIED, with
  // the evidence printed, never faked.
  let startBtn = await hitScrolled("ground-fight-start");
  if (!startBtn) { await sleep(2500); startBtn = await hitScrolled("ground-fight-start"); }
  const fIdle = await fight();
  if (!startBtn) {
    await screenshot(page, `${SHOTS}/subcolony-no-fight-door.png`);
    return notVerified(`no First fight door on the sub-colony ground (fight probe: ${JSON.stringify(fIdle)}) — this ground hosts no live hero fight in this build; its defense is the bench's turret/garrison layer. The surface proof (S1–S3) stands; the under-fire walk is not hostable here`);
  }
  if (startBtn.covered) return fail("the fight-start door stands but is covered — the ground is not clear to grade");
  // Join from the fight's last stretch, as on the other grounds.
  await walkOutTo(24);
  const dJoin = await doorDist();
  const startBtn2 = await hitScrolled("ground-fight-start");
  if (!startBtn2 || startBtn2.covered) return fail("the fight-start door vanished or is covered at the join point");
  await tap(page, startBtn2.x, startBtn2.y);
  let hp = 1;
  const t0 = Date.now();
  const nav = makeNav();
  while (Date.now() - t0 < 60000) {
    const f = await fight();
    if (!f) { await sleep(700); continue; }
    const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
    if (!alive.length) break;
    const near = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
    if (near.dist <= 30) break;
    const dd = await doorDist();
    if (dd !== null && dd > 34) { await sleep(800); continue; }
    await nav(near.x, near.z, 700);
  }
  while (Date.now() - t0 < 105000) {
    const f = await fight();
    if (!f) { await sleep(700); continue; }
    if (f.phase === "won") return fail("the hero won the fight outright — the walk home cannot be graded under fire this run");
    if (f.heroHp01 < 0.995) { hp = f.heroHp01; break; }
    await aimAtNearest();
    await holdFire(600);
    await sleep(250);
  }
  if (hp >= 0.995) return fail("no return fire landed after joining the fight — the walk cannot be graded under fire");
  // Mid-fight, mid-field: BOTH exits refuse.
  await keyTap("Escape");
  await sleep(700);
  if (!(await testIdPresent("subcolony-section-page"))) return fail("Escape left the sub-colony ground under fire");
  if (!(await tapTestId("subcolony-section-return"))) return fail("the section Return was not tappable mid-fight");
  await sleep(700);
  if (!(await testIdPresent("subcolony-section-page"))) return fail("the section Return left the ground under fire — a death-dodge on this host");
  if (!(await gateVisible())) return fail("the section Return did not answer with the way home under fire");
  const hpWalkStart = (await fight())?.heroHp01 ?? hp;
  const dr = await doorAt();
  if (!dr) return fail("the probe lost the door");
  // The walk home rides the planned route (the same waypoint
  // walker as S3) — under fire is no time to grind a wall.
  const wps = (await planWaypoints(dr.x, dr.z)) ?? [{ x: dr.x, z: dr.z }];
  console.log(`[bexit] S4 route home via ${wps.length} waypoint(s): ${JSON.stringify(wps.map((w) => ({ x: Math.round(w.x * 10) / 10, z: Math.round(w.z * 10) / 10 })))}`);
  let wpIdx = 0;
  let minHp = hpWalkStart;
  let leftEarly = false;
  let stepped = false;
  let fellOnWalk = false;
  let fellInferred = false;
  let fellSigned = false;
  const navHome = makeNav();
  lastTrail = [];
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16 }).catch(() => {});
  for (let i = 0; i < 90 && !stepped; i++) {
    const fNow = await fight();
    if (fNow?.phase === "fallen") { fellOnWalk = true; break; }
    if (!(await testIdPresent("ground-view"))) {
      // The Fall's eject races this read (B3's loop waits for its
      // host's down-report on view loss). THIS host now stands
      // its down-report too (subcolony-down-report fix, off
      // c8d92f1 — before it, the page discarded the payload and
      // closed silently, and a fall signed itself only as
      // closure): read the standing report FIRST, the way B3
      // does. The phase's last chance and the exit-inventory
      // inference stay as the backstop for a closure no report
      // signs.
      const rep = await waitFor(() => byTestId("subcolony-down-report"), 4000, "sub-colony down-report after view loss");
      if (rep) { fellOnWalk = true; fellSigned = true; break; }
      let phase = null;
      for (let w = 0; w < 5; w++) {
        phase = (await fight().catch(() => null))?.phase ?? phase;
        if (phase) break;
        await sleep(700);
      }
      if (phase === "fallen") fellOnWalk = true;
      else if (phase === null) { fellOnWalk = true; fellInferred = true; }
      else leftEarly = true;
      break;
    }
    const prompt = await byTestId("ground-door-step");
    if (prompt && !prompt.covered) {
      await screenshot(page, `${SHOTS}/subcolony-at-the-door-under-fire.png`);
      const tapped = await tapTestId("ground-door-step");
      if (!tapped) return fail("the door prompt stood but the tap did not take");
      stepped = true;
      break;
    }
    const pNow = await pose();
    if (pNow) {
      lastTrail.push({ x: Math.round(pNow.x * 10) / 10, z: Math.round(pNow.z * 10) / 10 });
      while (wpIdx < wps.length - 1 && Math.hypot(wps[wpIdx].x - pNow.x, wps[wpIdx].z - pNow.z) <= 2.0) wpIdx++;
    }
    const wp = wps[Math.min(wpIdx, wps.length - 1)];
    await navHome(wp.x, wp.z, 800);
    const f = await fight();
    if (f && f.heroHp01 < minHp) minHp = f.heroHp01;
  }
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16 }).catch(() => {});
  if (fellOnWalk) {
    console.log(`[bexit] S4 trail (${lastTrail.length} samples): ${JSON.stringify(lastTrail)}`);
    if (fellSigned) return fail(`he FELL on the walk home at hp 0 (min sampled ${minHp.toFixed(3)}) — the Fall's eject signed it with the standing subcolony-down-report (S5 grades the report itself); the books closed on the ground, as the law demands; the leg's pacing outlasted his health`);
    if (fellInferred) return fail(`the ground closed mid-walk with no step taken, no leave path open, and no report standing — the Fall's eject is the only cause left in this host's exit inventory (min sampled hp ${minHp.toFixed(3)}); the leg's pacing outlasted his health`);
    return fail(`he FELL on the walk home at hp 0 (min sampled ${minHp.toFixed(3)}) — the books closed on the ground, as the law demands; the leg's pacing outlasted his health`);
  }
  if (leftEarly) return fail("the ground view closed mid-walk without the step and without a fall — a leave completed somewhere it must not");
  if (!stepped) {
    const boxes = await sceneBoxes().catch(() => null);
    const end = lastTrail[lastTrail.length - 1];
    const nb = end ? nearestBox(boxes, end.x, end.z) : null;
    console.log(`[bexit] S4 trail (${lastTrail.length} samples): ${JSON.stringify(lastTrail)}`);
    return fail(`never reached the door prompt in 90 nav cycles; trail end ${JSON.stringify(end)}; nearest box ${JSON.stringify(nb)}`);
  }
  const gone = await waitFor(async () => ((await testIdPresent("subcolony-section-page")) ? null : true), 12000, "section page closes at the step");
  if (!gone) return fail("the step through did not close the section page");
  if (minHp >= hpWalkStart - 0.001) return fail(`no damage landed DURING the walk (hp ${hpWalkStart.toFixed(3)} → min ${minHp.toFixed(3)}) — the books must stay open until the step`);
  return pass(`joined ~${dJoin !== null ? dJoin.toFixed(0) : "?"} m out; soak hp ${hp.toFixed(3)}; walk hp ${hpWalkStart.toFixed(3)} → ${minHp.toFixed(3)} (damage on the walk); Escape + section Return both refused mid-fight; the page closed only at the step`);
});

// ---------- S5 — sub-colony fall: the down-report stands -------------
await step("S5", "sub-colony fall: the Fall stands the down-report over the page; drop back in re-enters; dismiss closes home", async () => {
  // ENTRY — wherever S4 left this host: a standing report is
  // answered by its own drop-back-in door; a standing ground is
  // used as it stands; anything else takes the S-road in.
  const enterGround = async () => {
    if (await testIdPresent("subcolony-down-report")) {
      if (!(await tapTestId("subcolony-drop-back-in"))) return false;
      await sleep(1500);
    }
    if ((await testIdPresent("subcolony-section-page")) && (await testIdPresent("ground-view"))) return true;
    return openSubcolonyGround();
  };
  // JOIN + STAND EXPOSED — S4's join (walk out, start the fight,
  // close), then TRADE DEEP: keep fighting in the open until his
  // health is at 0.35 or under (run 4's trade stopped at first
  // blood, 0.995, and the soak then had ~0.9 of health to burn
  // through a variable drain — it reached 0.101 as the clock
  // died; run 3's trade happened to hand the soak 0.34 and he
  // fell on its first sample). A round he WINS is re-fought via
  // the panel's own Fight-again door (up to 3 rounds). Then the
  // shadowing soak below finishes what the trade started.
  const joinAndFall = async () => {
    await sleep(1200);
    let hp = 1;
    let joined = false;
    for (let round = 0; round < 3 && !joined; round++) {
      let f = await fight().catch(() => null);
      if (f?.phase === "won") {
        if (!(await tapTestId("ground-fight-again"))) return { code: "no-fight-again", hp: 1 };
        await sleep(900);
        f = await fight().catch(() => null);
      }
      if (!f || f.phase === "idle") {
        let sb = await hitScrolled("ground-fight-start");
        if (!sb) { await sleep(2500); sb = await hitScrolled("ground-fight-start"); }
        if (!sb) return { code: "no-fight-door", hp: 1 };
        if (sb.covered) return { code: "fight-door-covered", hp: 1 };
        await walkOutTo(24);
        const sb2 = await hitScrolled("ground-fight-start");
        if (!sb2 || sb2.covered) return { code: "fight-door-lost", hp: 1 };
        await tap(page, sb2.x, sb2.y);
        await sleep(800);
      }
      const t0 = Date.now();
      const nav = makeNav();
      while (Date.now() - t0 < 60000) {
        const fx = await fight().catch(() => null);
        if (!fx) { await sleep(700); continue; }
        if (fx.phase === "fallen") return { code: "fallen", hp: fx.heroHp01 };
        const alive = fx.members.filter((m) => m.state !== "dead" && m.state !== "dying");
        if (!alive.length) break;
        const near = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
        if (near.dist <= 30) break;
        const dd = await doorDist();
        if (dd !== null && dd > 34) { await sleep(800); continue; }
        await nav(near.x, near.z, 700);
      }
      let wonRound = false;
      while (Date.now() - t0 < 240000) {
        const fx = await fight().catch(() => null);
        if (!fx) { await sleep(700); continue; }
        if (fx.phase === "won") { wonRound = true; hp = fx.heroHp01; break; }
        if (fx.phase === "fallen") return { code: "fallen", hp: fx.heroHp01 };
        hp = fx.heroHp01;
        if (hp <= 0.35) break;
        // stay in their teeth while trading, like the soak does
        const alive = fx.members.filter((m) => m.state !== "dead" && m.state !== "dying");
        if (alive.length) {
          const near = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
          if (near.dist > 26) await nav(near.x, near.z, 700);
        }
        await aimAtNearest();
        await holdFire(600);
        await sleep(250);
      }
      if (wonRound) { hp = 1; continue; }
      if (hp > 0.35) return { code: "trade-stalled", hp };
      joined = true;
    }
    if (!joined) return { code: "won-out", hp };
    // STAND EXPOSED — stay in the fight's teeth until he falls:
    // shadow the nearest living patrol member at ~20 m in the
    // open field, token burst every ~10 s, never toward the
    // door, never behind anything. Two convicted failures shape
    // this: run 1 stood SILENT for 240 s and never fell (the
    // patrol leaves a hero who stops fighting); run 2 stood at
    // the approach's end and took one volley (0.687 → 0.274 in a
    // single sample) then a four-minute plateau at exactly
    // 0.274 — range said close, but the stand point sat in the
    // section bunker's shadow and no sightline ever reopened
    // (the re-close only fired past 34 m). Shadowing the patrol
    // itself keeps the sightlines the walks bleed under. The
    // eject kills the probe; the standing report is the fall's
    // signature from then on.
    const t1 = Date.now();
    let lastHp = hp;
    let lastBurst = 0;
    const soakNav = makeNav();
    const samples = [];
    while (Date.now() - t1 < 420000) {
      await sleep(2500);
      const fx = await fight().catch(() => null);
      if (fx) {
        lastHp = fx.heroHp01;
        samples.push(Math.round(lastHp * 1000) / 1000);
        if (fx.phase === "fallen") { console.log(`[bexit] S5 soak samples: ${JSON.stringify(samples)}`); return { code: "fallen", hp: lastHp }; }
        if (fx.phase === "won") { console.log(`[bexit] S5 soak samples: ${JSON.stringify(samples)}`); return { code: "won-standing", hp: lastHp }; }
        const alive = fx.members.filter((m) => m.state !== "dead" && m.state !== "dying");
        if (alive.length) {
          const near = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
          if (near.dist > 22) await soakNav(near.x, near.z, 700);
        }
      }
      if (await testIdPresent("subcolony-down-report")) { console.log(`[bexit] S5 soak samples: ${JSON.stringify(samples)}`); return { code: "fallen", hp: lastHp }; }
      if (!(await testIdPresent("subcolony-section-page"))) return { code: "page-lost", hp: lastHp };
      if (Date.now() - lastBurst > 10000) {
        lastBurst = Date.now();
        await aimAtNearest().catch(() => {});
        await holdFire(500).catch(() => {});
      }
    }
    console.log(`[bexit] S5 soak samples (never fell): ${JSON.stringify(samples)}`);
    return { code: "never-fell", hp: lastHp };
  };

  if (!(await enterGround())) return fail("could not stand on the sub-colony ground");
  await sleep(1200);
  const fall1 = await joinAndFall();
  if (fall1.code !== "fallen") return fail(`the first fall never came (${fall1.code}, last sampled hp ${fall1.hp.toFixed(3)}) — the report cannot be graded without it`);
  const report = await waitFor(() => byTestId("subcolony-down-report"), 20000, "sub-colony down-report after the Fall");
  if (!report) return fail("the Fall ejected and NO down-report stands — the page took the fall silently (the §11 seam, unfixed)");
  if (report.covered) return fail("the down-report stands but is covered");
  if (await testIdPresent("ground-view")) return fail("the ground view still stands after the Fall's eject");
  if (!(await testIdPresent("subcolony-section-page"))) return fail("the section page closed on the fall — the report must stand OVER it, the §11 seam");
  await screenshot(page, `${SHOTS}/subcolony-downreport-stands.png`);
  // DROP BACK IN — the report's own door: back on the ground, at
  // the door, on a fresh field (the Fall wipes the session).
  if (!(await tapTestId("subcolony-drop-back-in"))) return fail("the report's Drop back in door was not tappable");
  const backIn = await waitFor(async () => ((await testIdPresent("ground-view")) ? true : null), 15000, "ground stands after drop back in");
  if (!backIn) return fail("drop back in did not return him to the ground");
  if (await testIdPresent("subcolony-down-report")) return fail("the down-report still stands after drop back in");
  const dBack = await doorDist();
  if (dBack === null || dBack > 3.5) return fail(`drop back in did not land him at the door (probe dist ${dBack})`);
  const promptBack = await byTestId("ground-door-step");
  if (!promptBack) return fail("no door prompt at the drop-back-in spawn");
  await screenshot(page, `${SHOTS}/subcolony-downreport-drop-back-in.png`);
  // SECOND FALL — the dismiss closes the page home (the home
  // pattern: this stage has nowhere else to stand).
  const fall2 = await joinAndFall();
  if (fall2.code !== "fallen") return fail(`the second fall never came (${fall2.code}, last sampled hp ${fall2.hp.toFixed(3)}) — the dismiss cannot be graded without it`);
  const report2 = await waitFor(() => byTestId("subcolony-down-report"), 20000, "sub-colony down-report after the second Fall");
  if (!report2) return fail("the second Fall stood no down-report");
  await screenshot(page, `${SHOTS}/subcolony-downreport-stands-again.png`);
  if (!(await tapTestId("subcolony-down-dismiss"))) return fail("the report's dismiss door was not tappable");
  const pageGone = await waitFor(async () => ((await testIdPresent("subcolony-section-page")) ? null : true), 12000, "section page closes at the dismiss");
  if (!pageGone) return fail("the dismiss did not close the section page home");
  const key = await subKeyOf();
  const listBack = (key && (await byTestId(`subcolony-go-${key}`))) || (await byTestId("cradle-subcolonies"));
  if (!listBack) return fail("the Cradle sub-colony list does not stand after the dismiss");
  await screenshot(page, `${SHOTS}/subcolony-downreport-dismissed.png`);
  return pass(`fell under fire (hp sampled to ${fall1.hp.toFixed(3)} on the trade); the eject stood subcolony-down-report OVER the section page — the page did not close, the ground is gone; drop back in returned him to the ground at the door (${dBack.toFixed(1)} m, prompt standing, report gone); a second fall's report stood again and its dismiss closed the page to the Cradle list`);
});

// ---------- verdict ---------------------------------------------------
const fails = results.filter((r) => r.status === "FAIL");
const nvs = results.filter((r) => r.status === "NOT VERIFIED");
console.log(`\n[bexit] ${results.filter((r) => r.status === "PASS").length}/${results.length} legs PASS · ${nvs.length} NOT VERIFIED${exceptions.length ? ` · ${exceptions.length} page exceptions` : ""}`);
for (const e of exceptions.slice(0, 5)) console.log(`[bexit] exception: ${e}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
