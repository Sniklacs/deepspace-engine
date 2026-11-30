// OPS GROUND DOORS — RENDER PROOF DRIVE (Nov 23 2026, the Operations
// fold pass). Hans's defect family: a door that exists in code and
// never shows in the rendered room is not there. This drive proves, at
// phone size (390×844) on a fresh rig account against a locally served
// build of THIS tree:
//   1. Camp → Operations opens; the room renders (ops-rip present).
//   2. GROUND DOORS stand in the tear — count [data-testid^=ops-ground-door-]
//      and screenshot the room with the doors visible.
//   3. Tap a site → the readout carves its facts + the satellite block
//      (ops-satellite-block) stands; screenshot.
//   4. Tap the OFFICER → his line carves (Azazel-3) — the voice call
//      itself is voiceEngine.cue in OperationsRoom.officerSpeak
//      (audio cannot be screenshot; the carved caption is the proof
//      the tap landed and spoke).
//   5. Tap a site's GROUND DOOR → the site ground opens
//      (SiteGroundPage surface) — screenshot.
// Scaffolding (boot/build/serve/found) copied from dust-lands-drive.mjs.
// Run: cd site && bun flow-check/ops-ground-doors-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";
import { ZONES } from "../src/game/zones.ts";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-ops-doors/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4547);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || `/home/hatch/workspace/.flow-profile-ops-${Date.now()}`;
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(11)} ${id.padEnd(4)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/dust-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const notreached = (note) => ({ status: "NOT REACHED", note });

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
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
// PROBE FIX (drive 1, 2026-11-23): founding SUCCEEDED (save written,
// race draconians) but the exact-"World"-button check missed because a
// nearby-cradles panel stood open over the nav — a probe-aim defect,
// not a product defect. inGame now accepts the Exploration nav too,
// and closeTopPanel clears open panels before nav steps.
const inGame = async () => {
  if (await findBtn("World", true).catch(() => null)) return true;
  const nav = await evaluate(page, `(() => [...document.querySelectorAll('button, [role="button"], a')].some(x => x.offsetParent && x.textContent.trim().startsWith('Exploration')))()`).catch(() => false);
  return !!nav;
};
const closeTopPanel = async () => {
  for (let i = 0; i < 3; i++) {
    const x = await evaluate(page, `(() => {
      const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      if (!bs.length) return null;
      const b = bs[bs.length - 1];
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(700);
  }
};
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1000);
  }
};
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const head = [...document.querySelectorAll('div, h1, h2, h3')].find(d => /THE DAILY DEBRIEF/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200);
      let box = head;
      while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '✕')) box = box.parentElement;
      if (!box) return null;
      const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
};
const dismissNotif = async () => {
  const t = await bodyText().catch(() => "");
  if (!/Your team is away/i.test(t)) return;
  const b = await findBtn("Not now", true).catch(() => null);
  if (b) { await tap(page, b.x, b.y); await sleep(800); }
};

// ---- boot: build, seed the ecology, serve ---------------------------------
await mkdir(SHOTS, { recursive: true });
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0 = Date.now();
  while ((await held()) && Date.now() - t0 < 15 * 60 * 1000) {
    console.log("[dust] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (await held()) { console.error("[dust] port 443 never freed"); process.exit(2); }
}
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[dust] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const ecoPath = `${SITE_DIR}data/world-sites.json`;
await mkdir(`${SITE_DIR}data`, { recursive: true });
await writeFile(ecoPath, JSON.stringify({
  version: 1,
  lives: {
    "outer-ruins": { zoneId: "outer-ruins", slotId: "outer-ruins", generation: 0, capacityMax: 90, capacityLeft: 90, velocity: 1, bornAt: Date.now(), retiredAt: null },
  },
  risen: {},
  spends: {},
}, null, 2));
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[dust] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[dust] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 220) : "UNREACHABLE"}`);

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

// ---- account helpers -------------------------------------------------------
const PW = "OpsRig!Pass2026";
async function foundAccount(colonyName) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const ready = await waitReady(180000);
  if (!ready) throw new Error("page never rendered a known surface");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  const username = `OpsRig${String(Date.now()).slice(-6)}`;
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, username);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) throw new Error("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(5000);
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  // PROBE FIX 3 (inventory-proven): current founding ends on a CHOOSE
  // YOUR GROUND placement grid — the colony is not in the game until a
  // ground cell is touched down on. Tap the colony's own cell ONCE
  // (re-tapping can toggle the selection off — drive 4's race), then
  // poll for the "Settle on the surveyed ground" confirm that renders
  // below the grid, tap it, and wait for the surface to leave.
  {
    const t0 = await bodyText().catch(() => "");
    if (/Choose your ground|FOUNDING A COLONY/i.test(t0)) {
      const cell = await evaluate(page, `(() => {
        const cells = [...document.querySelectorAll('[data-testid^="founding-cell-"]')].filter(x => x.offsetParent);
        const mine = cells.find(x => /Cradle/i.test(x.getAttribute('aria-label') || ''));
        const empty = cells.find(x => /empty, full clearance/i.test(x.getAttribute('aria-label') || ''));
        const el = mine || empty;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, aria: el.getAttribute('aria-label') };
      })()`).catch(() => null);
      if (cell) { await tap(page, cell.x, cell.y); await sleep(1500); }
      let settled = false;
      for (let i = 0; i < 12 && !settled; i++) {
        const confirm = await findBtn(/Settle on the surveyed ground/i).catch(() => null)
          || await findBtn(/Found my colony here/i).catch(() => null);
        if (confirm && !confirm.disabled) { await tap(page, confirm.x, confirm.y); await sleep(3000); }
        const t = await bodyText().catch(() => "");
        settled = !/Choose your ground/i.test(t);
        if (!settled) await sleep(1000);
      }
    }
  }
  if (!(await inGame())) {
    await closeTopPanel();
    await page.send("Page.reload", {});
    await sleep(7000);
    await dismissDebrief();
    await dismissCard();
  }
  if (!(await inGame())) {
    const inv = await evaluate(page, `(() => [...document.querySelectorAll('button, [role="button"], a')].filter(x => x.offsetParent).map(x => x.textContent.trim().slice(0, 40)).slice(0, 60))()`).catch(() => []);
    await writeFile(`${SHOTS}/debug-buttons.txt`, JSON.stringify(inv, null, 1)).catch(() => {});
    throw new Error(`never reached the in-game surface; visible buttons: ${inv.slice(0, 12).join(" | ")}`);
  }
  await dismissDebrief();
  await dismissCard();
  const token = await evaluate(page, `localStorage.getItem('deepspace_session_token')`);
  return { username, id: username.toLowerCase(), token };
}

// ---- the Operations journey -------------------------------------------------
const tapTestid = async (tid) => {
  const pt = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="${tid}"]');
    if (!el || !el.offsetParent) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  })()`);
  if (!pt) return null;
  await tap(page, pt.x, pt.y);
  return pt;
};
const tapTestidPrefix = async (prefix) => {
  // PROBE AIM (the standing law — audit the probe before the product):
  // in the crowded tear a site's centre can be covered by a neighbour's
  // figure or an eye. A player's finger finds a tappable spot; the
  // probe does the same — the first candidate whose centre point is
  // actually the candidate itself (elementFromPoint), never a blind
  // centre-tap into a pile-up.
  const pt = await evaluate(page, `(() => {
    const els = [...document.querySelectorAll('[data-testid^="${prefix}"]')].filter(x => x.offsetParent);
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      if (hit && (hit === el || el.contains(hit))) {
        return { tid: el.getAttribute('data-testid'), x: cx, y: cy, w: r.width, h: r.height };
      }
    }
    return null;
  })()`);
  if (!pt) return null;
  await tap(page, pt.x, pt.y);
  return pt;
};
const hasTestid = (tid) => evaluate(page, `!!document.querySelector('[data-testid="${tid}"]')`);

const acct = await step("0", "found a fresh rig account", async () => {
  const a = await foundAccount("OpsRig Hold");
  return pass(`founded as ${a.username}`, a);
});

await step("1", "Operations opens from the Camp post", async () => {
  if (!acct) return notreached("no account");
  // the prologue stands at every login — skip it like a player does
  const skip = await tapTestid("door-prologue-skip").catch(() => null);
  if (skip) await sleep(2500);
  // the adjutant's first meet stands next on a fresh account — skip it too
  const meet = await tapTestid("adjutant-meet-skip").catch(() => null);
  if (meet) await sleep(2000);
  await dismissDebrief();
  await dismissCard();
  await dismissNotif();
  // land on the Camp stage: the bottom-nav camp slot, else a Camp button
  const navCamp = await tapTestid("nav-tab-camp").catch(() => null);
  if (!navCamp) { const b = await findBtn("Camp", true).catch(() => null); if (b) { await tap(page, b.x, b.y); await sleep(1500); } }
  await sleep(1200);
  const post = await tapTestid("camp-place-operations");
  if (!post) {
    const inv = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid]')].map(x => x.getAttribute('data-testid')).filter(Boolean).slice(0, 80))()`).catch(() => []);
    return notreached(`no camp-place-operations post; testids: ${inv.join(",").slice(0, 200)}`);
  }
  await sleep(2500);
  if (!(await hasTestid("ops-rip"))) return fail("Operations did not render (no ops-rip)");
  return pass("the room renders");
});

await step("2", "GROUND DOORS stand in the tear", async () => {
  if (!(await hasTestid("ops-rip"))) return notreached("the room never opened (leg 1)");
  const doors = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="ops-ground-door-"]')].filter(x => x.offsetParent).map(x => x.getAttribute('data-testid')))()`);
  const eyes = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="ops-eye-"]')].filter(x => x.offsetParent).length)()`);
  await screenshot(page, `${SHOTS}/ops-1-room-doors.png`);
  if (!doors.length) return fail("no ground door rendered in the tear");
  return pass(`${doors.length} ground doors standing (${doors.slice(0, 3).join(", ")}…), ${eyes} eyes overhead — screenshot ops-1-room-doors.png`);
});

await step("3", "tap a site — facts + the sky block carve", async () => {
  const site = await tapTestidPrefix("ops-site-");
  if (!site) return notreached("no site in the tear");
  await sleep(1500);
  const sat = await hasTestid("ops-satellite-block");
  const walk = await hasTestid("ops-walk-selected");
  await screenshot(page, `${SHOTS}/ops-2-site-readout.png`);
  if (!sat) return fail("satellite block missing from the readout");
  return pass(`site ${site.tid} selected; satellite block stands; walk stone ${walk ? "stands" : "ABSENT"} — screenshot ops-2-site-readout.png`);
});

await step("4", "tap the OFFICER — his line carves (he speaks)", async () => {
  const before = await bodyText();
  const off = await tapTestid("ops-officer");
  if (!off) return notreached("no officer in the room");
  await sleep(1200);
  const after = await bodyText();
  await screenshot(page, `${SHOTS}/ops-3-officer.png`);
  if (!/Azazel-3:/.test(after) || /Azazel-3:/.test(before)) return fail("officer line did not carve on tap");
  return pass(`officer tapped at ${Math.round(off.w)}×${Math.round(off.h)}px target; "Azazel-3: …" carved — screenshot ops-3-officer.png (voice: voiceEngine.cue, speaker azazel-3)`);
});

await step("5", "tap a GROUND DOOR — the site ground opens", async () => {
  // EVENT RECORDER (diagnostic): name what the touch actually hits.
  await evaluate(page, `(() => {
    window.__ev = [];
    const rec = (e) => { const t = e.target; const near = t && t.closest ? t.closest('[data-testid]') : null; window.__ev.push(e.type + '->' + (t && t.tagName) + '.' + String(t && t.className).slice(0, 60) + ' near=' + (near ? near.dataset.testid : 'none')); };
    for (const t of ['pointerdown','pointerup','pointercancel','touchstart','touchend','click']) window.addEventListener(t, rec, true);
    return true;
  })()`).catch(() => null);
  const door = await tapTestidPrefix("ops-ground-door-");
  if (!door) return notreached("no ground door to tap");
  const evs = await evaluate(page, `window.__ev || []`).catch(() => []);
  console.log(`    [door tap events on ${door.tid}: ${JSON.stringify(evs)}]`);
  await sleep(4000);
  let ground = await hasTestid("site-ground-page");
  if (ground) {
    await screenshot(page, `${SHOTS}/ops-4-ground.png`);
    return pass(`door ${door.tid} crossed into site-ground-page — screenshot ops-4-ground.png`);
  }
  // CONTROL (probe-vs-product): fire the same door's click directly.
  // If the ground now opens, the wiring is sound and the CDP touch was
  // swallowed somewhere above the button; if it still does not open,
  // the defect is in the product chain itself.
  const clicked = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="${door.tid}"]');
    if (!el) return false;
    el.click();
    return true;
  })()`);
  await sleep(4000);
  ground = await hasTestid("site-ground-page");
  const ripGone = !(await hasTestid("ops-rip"));
  await screenshot(page, `${SHOTS}/ops-4-ground.png`);
  if (ground) return fail(`CDP tap on ${door.tid} did NOT cross, but el.click() DID — the touch is swallowed above the door (probe/hit-layer defect in the room)`);
  return fail(`the ground did not open via ${door.tid} — tap AND el.click() (clicked=${clicked}) both failed (rip gone: ${ripGone}) — product chain defect`);
});

console.log("\n===== OPS GROUND DOORS DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(11)} ${r.id} ${r.name}${r.note ? " — " + r.note : ""}`);
if (exceptions.length) console.log(`page exceptions: ${exceptions.slice(0, 4).join(" | ")}`);
const failed = results.filter((r) => r.status === "FAIL").length;
console.log(failed === 0 ? "DRIVE DONE — no FAIL legs" : `DRIVE DONE — ${failed} FAIL leg(s)`);
process.exit(failed === 0 ? 0 : 1);
