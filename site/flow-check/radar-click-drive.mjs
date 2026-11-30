// ===========================================================================
// THE RADAR-CLICK DRIVE — owner defect (Nov 30 2026): "I still can't
// click on anything through the radar" in the overland POV. Drives
// the REAL GroundRadarDisc (radar-click harness) at phone size with
// REAL touch taps at each blip's hit-circle center, and reads the
// callback log the harness records. Also probes elementFromPoint at
// each blip (blocker check) and compares a mouse click.
// Run: cd site && bun flow-check/radar-click-drive.mjs
// ===========================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, click as libClick, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4743";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9583";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/radar-click-2026-11-30/shots";
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}/radar-click-harness.html`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-radar-click";
const W = 390, H = 844;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[radar] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}

const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let viteLog = "";
vite.stdout.on("data", (d) => { viteLog += d; });
vite.stderr.on("data", (d) => { viteLog += d; });

async function waitServer() {
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return true;
    } catch {}
    await sleep(500);
  }
  return false;
}

let page = null;
let proc = null;
const ev = (expr, awaitPromise = false) => evaluate(page, expr, awaitPromise);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[radar] waitFor TIMEOUT: ${label}`);
  return null;
}
const logNow = () => ev(`(window.__radarLog ?? []).join("|")`);
async function logDelta(before) {
  const now = (await logNow()) || "";
  const b = before ? before.split("|").filter(Boolean).length : 0;
  return now.split("|").filter(Boolean).slice(b);
}
// Center of an element inside an instance container. Scroll first,
// let the scroll settle, THEN measure — measuring mid-scroll was
// this drive's own first-run defect (taps landing on the instance
// below).
const centerIn = async (inst, sel) => {
  await ev(`(() => {
    const root = document.querySelector('[data-testid="${inst}"]');
    const el = root && root.querySelector(${JSON.stringify(sel)});
    if (el) el.scrollIntoView({ block: "center" });
    return !!el;
  })()`);
  await sleep(500);
  return ev(`(() => {
    const root = document.querySelector('[data-testid="${inst}"]');
    const el = root && root.querySelector(${JSON.stringify(sel)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  })()`);
};
// A point in disc coords inside an instance's svg (for marks that
// carry no hit element of their own — presence sectors, the door:
// the tap field resolves them by position).
const discPointIn = async (inst, dx, dy) => {
  await ev(`(() => { const root = document.querySelector('[data-testid="${inst}"]'); const svg = root && root.querySelector("svg"); if (svg) svg.scrollIntoView({ block: "center" }); return !!svg; })()`);
  await sleep(500);
  return ev(`(() => {
    const root = document.querySelector('[data-testid="${inst}"]');
    const svg = root && root.querySelector("svg");
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    return { x: r.x + ((${dx} + 1.09) / 2.18) * r.width, y: r.y + ((${dy} + 1.09) / 2.18) * r.height };
  })()`);
};
async function tapPoint(pt, expectEntry, label) {
  if (!pt) { check(label, false, "point not found"); return; }
  const top = await topAt(Math.round(pt.x), Math.round(pt.y));
  const before = await logNow();
  await libTap(page, Math.round(pt.x), Math.round(pt.y));
  await sleep(500);
  const delta = await logDelta(before);
  check(label, delta.includes(expectEntry), `top=${top} delta=[${delta.join(", ")}]`);
}
const topAt = (x, y) =>
  ev(`(() => {
    const el = document.elementFromPoint(${x}, ${y});
    if (!el) return "none";
    return el.tagName + ":" + (el.getAttribute("data-testid") || el.getAttribute("class") || "");
  })()`);

async function tapMark(inst, sel, expectEntry, label, expectDoor) {
  const c = await centerIn(inst, sel);
  if (!c) { check(label, false, "hit element not found"); return; }
  const top = await topAt(Math.round(c.x), Math.round(c.y));
  const before = await logNow();
  await libTap(page, Math.round(c.x), Math.round(c.y));
  await sleep(500);
  const delta = await logDelta(before);
  let ok = delta.includes(expectEntry);
  if (typeof expectDoor === "string") ok = ok && delta.includes(expectDoor);
  if (expectDoor === null) ok = ok && !delta.some((d) => d.startsWith("door:"));
  check(label, ok, `top=${top} delta=[${delta.join(", ")}]`);
}

try {
  if (!(await waitServer())) { console.log("[radar] FAIL — vite never came up\n" + viteLog); process.exit(1); }
  await rm(PROFILE, { recursive: true, force: true });
  const launched = await launchChrome(PROFILE);
  proc = launched.proc;
  const browser = await CDP.connect(launched.wsUrl);
  page = await attachPage(browser, "about:blank");
  await emulate(page, { width: W, height: H, dpr: 2 });
  await page.send("Page.navigate", { url: BASE });
  const mounted = await waitFor(() => ev(`!!document.querySelector('[data-testid="ground-radar-disc"]')`), 45000, "disc mount");
  check("harness mounts the standing disc", !!mounted);
  await sleep(800);
  await mkdir(SHOTS, { recursive: true });
  await screenshot(page, `${SHOTS}/01-harness.png`).catch(() => {});

  // INSTANCE A — the standing disc, GroundView's full dress. Every
  // own mark must now fire its DOOR (the fix); the enemy kinds,
  // waypoints and bunkers stay designation-only by design.
  await tapMark("instance-a", '[data-testid="ground-radar-contact-enemy-1-hit"]', "marktap:contact:enemy-1", "A touch tap on CONTACT designates it (wheel rides the designation)", null);
  await tapMark("instance-a", '[data-testid="ground-radar-bunker-bk-mine-hit"]', "marktap:bunker:bk-mine", "A touch tap on own BUNKER designates it (no bunker door in this surface)", null);
  await tapMark("instance-a", '[data-testid="ground-radar-bunker-bk-neutral-hit"]', "marktap:bunker:bk-neutral", "A touch tap on neutral BUNKER designates it", null);
  await tapMark("instance-a", '[data-testid="ground-radar-turret-gp-t-417-hit"]', "marktap:turret:gp-t-417", "A touch tap on a FIELDED TURRET opens its card", "door:turret-card:t-417");
  await tapMark("instance-a", '[data-testid="ground-radar-turret-sp-box-22-hit"]', "marktap:turret:sp-box-22", "A touch tap on a SITE turret designates only (no card for site guns)", null);
  await tapMark("instance-a", '[data-testid="ground-radar-vehicle-buggy-hit"]', "marktap:buggy:buggy", "A touch tap on BUGGY opens the machine wheel", "door:vehicle-wheel:buggy");
  await tapMark("instance-a", '[data-testid="ground-radar-troop-squad-1-hit"]', "marktap:squad:squad-1", "A touch tap on SQUAD opens its wheel", "door:squad-wheel:1");
  await tapMark("instance-a", '[data-testid="ground-radar-avatar-avatar-1-0-hit"]', "marktap:avatar:avatar-1-0", "A touch tap on AVATAR opens its squad's wheel", "door:squad-wheel:1");
  await tapMark("instance-a", '[data-testid="ground-radar-base-base-1-hit"]', "marktap:base:base-1", "A touch tap on BASE fires the base's door", "door:forward-base:base-1");
  await tapMark("instance-a", '[data-testid="ground-radar-waypoint-wp-1-hit"]', "marktap:waypoint:wp-1", "A touch tap on WAYPOINT designates it (seats active)", null);
  // Presence + door carry no hit element — the tap field resolves
  // them by position; tap their disc coords (sector mid-band point
  // for hero-9: r 0.525 at bearing 200° → (-0.180, +0.493)).
  await tapPoint(await discPointIn("instance-a", -0.18, 0.493), "marktap:presence:hero-9", "A touch tap on PRESENCE sector designates it");
  {
    const before = await logNow();
    const pt = await discPointIn("instance-a", 0.88, 0.12);
    await libTap(page, Math.round(pt.x), Math.round(pt.y));
    await sleep(500);
    const delta = await logDelta(before);
    check("A touch tap on the DOOR mark lights the guide home", delta.includes("marktap:door:door") && delta.includes("door:guide"), `delta=[${delta.join(", ")}]`);
  }

  // Empty glass (disc coords -0.55,-0.85 — no mark within the hit radius):
  // the standing disc's tap = the way home (guide), never a marktap.
  {
    const emptyPt = await discPointIn("instance-a", -0.55, -0.85);
    if (emptyPt) {
      const before = await logNow();
      await libTap(page, Math.round(emptyPt.x), Math.round(emptyPt.y));
      await sleep(500);
      const delta = await logDelta(before);
      check("A touch tap on EMPTY glass lights the way home (guide, no marktap)", delta.includes("guide") && !delta.some((d) => d.startsWith("marktap")), `delta=[${delta.join(", ")}]`);
    } else check("A empty-glass tap", false, "svg not found");
  }

  // Mouse comparison on the contact.
  {
    const c = await centerIn("instance-a", '[data-testid="ground-radar-contact-enemy-1-hit"]');
    const before = await logNow();
    await libClick(page, Math.round(c.x), Math.round(c.y));
    await sleep(500);
    const delta = await logDelta(before);
    check("A MOUSE click on CONTACT blip designates it", delta.includes("marktap:contact:enemy-1"), `delta=[${delta.join(", ")}]`);
  }
  await screenshot(page, `${SHOTS}/02-instance-a-taps.png`).catch(() => {});

  // INSTANCE B — the hudOff mini: tap restores, marks do not resolve (by design).
  {
    const c = await centerIn("instance-b", "svg");
    const before = await logNow();
    await libTap(page, Math.round(c.x), Math.round(c.y));
    await sleep(500);
    const delta = await logDelta(before);
    check("B mini tap = restore (minitap), no marktap by design", delta.includes("b:minitap") && !delta.some((d) => d.startsWith("b:marktap")), `delta=[${delta.join(", ")}]`);
  }

  // INSTANCE C — the bare glass (cockpit dress).
  await tapMark("instance-c", '[data-testid="ground-radar-contact-enemy-1-hit"]', "c:marktap:contact:enemy-1", "C touch tap on CONTACT blip designates it");
  await screenshot(page, `${SHOTS}/03-instance-c.png`).catch(() => {});

  const fails = results.filter((r) => !r.ok).length;
  console.log(`[radar] DONE — ${results.length - fails}/${results.length} pass`);
} finally {
  try { proc && proc.kill(); } catch {}
  vite.kill();
}
