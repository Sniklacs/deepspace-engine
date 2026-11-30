// dead-glass-drive.mjs — DEAD-GLASS CREW, P1: THE MISSING DRIVE BUTTON.
//
// Hans (Nov 19 2026, production, returning player): "I have no option
// to drive my fucking vehicles — where did the drive button go?"
//
// This drive walks the RETURNING player's road with a seeded day-60
// veteran (retvet — stocked colony, starter Scout in the shipyard,
// no machine record: both machines stand at the door parks):
//   login → Cradle → home-ground door → the ground.
// On the ground it audits every door to a driver's seat, by REAL
// TOUCH (lib tap = touch events), with elementFromPoint evidence:
//   A. the Machines door (veh-machines-open) — present? in viewport?
//      what stands on its centre?
//   B. the Machines window — Drive (veh-mount-buggy) and Take-up
//      (veh-take-ship) present, uncovered, tappable?
//   C. the seats themselves — tap Drive → seat().mode === "buggy";
//      dismount; tap Take up → seat().mode === "ship"; step out.
// Passes: 390×844 · 720×1640 · 390×844 at HUD dials 0.3/0.3
// (Hans runs his dials way down). Then a best-effort site-ground leg:
// the same audit on an exploration site's ground.
// Own loopback 127.0.0.147 · CDP 9777 · dist port 4817. DO NOT POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9777";
process.env.FLOW_BIND_IP = "127.0.0.147";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = new URL("./shots-dead-glass/", import.meta.url).pathname;
const PORT = 4817;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-dead-glass";
const PW = "test1234";
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(7)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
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
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[dg] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const shot = async (name) => { try { await screenshot(page, `${OUT}/${name}.png`); } catch {} };

// The audit: presence, geometry, and what physically stands on the
// element's centre (elementFromPoint) — the dead-glass instrument.
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = (cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight) ? document.elementFromPoint(cx, cy) : null;
  const desc = (n) => n ? (n.tagName + (n.getAttribute && n.getAttribute('data-testid') ? ':' + n.getAttribute('data-testid') : '') + ' "' + (n.textContent || '').trim().slice(0, 28) + '"') : null;
  return {
    present: true,
    rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    display: cs.display, visibility: cs.visibility,
    inViewport: r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight,
    cx: Math.round(cx), cy: Math.round(cy),
    top: desc(top),
    topIsSelf: !!top && (top === el || el.contains(top)),
    disabled: !!el.disabled,
    text: (el.textContent || '').trim().slice(0, 60),
  };
})()`).catch(() => ({ present: false, error: true }));
const tapTestId = async (testid) => {
  const a = await auditEl(testid);
  if (!a.present || !a.inViewport) return a;
  await T(a.cx, a.cy);
  return a;
};
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const vehNote = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-note"]'); return e ? e.textContent.trim().slice(0, 140) : null; })()`).catch(() => null);

// ---------- overlays (the door-fix crew's dismissal pattern) ----------
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    // The prologue film, if it stands, goes by its own skip door.
    if (await testIdPresent("door-prologue-skip").catch(() => false)) {
      await tapTestId("door-prologue-skip");
      await sleep(800);
      continue;
    }
    // THE STANDING CARDS, each by its own testid door (drives 3–6:
    // a class-based hunt here wasted three runs — "adjutant-meet"
    // is a data-testid, not a class):
    //   · the adjutant MEET card (z-50 over the Cradle door)
    //   · the adjutant WATCH tour card (over the door at 390/0.3)
    //   · a first-visit COACH MARK (over the Drive button itself,
    //     drive 5 pass C)
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it"]) {
      if (await testIdPresent(tid).catch(() => false)) {
        await tapTestId(tid);
        await sleep(900);
        return dismissOverlays(rounds - 1);
      }
    }
    // THE LANGUAGE GATE re-stands on a fresh page load (pass C's
    // double navigate): English is already ticked; its Continue is
    // the only door through. (Checked after the cards — the watch
    // card's own CONTINUE must not be tapped for the gate's.)
    if (/Choose your language/i.test(t)) {
      const cont = await findBtn(/Continue/i).catch(() => null);
      if (cont) { await T(cont.x, cont.y); await sleep(1500); continue; }
    }
    if (/ADJUTANT/i.test(t)) {
      const later = await findBtn("Later", true).catch(() => null) || await findBtn("I'm good", true).catch(() => null);
      if (later) { await T(later.x, later.y); await sleep(1200); continue; }
    }
    if (/FIRST VISIT/i.test(t)) {
      const x = await evaluate(page, `(() => {
        const b = [...document.querySelectorAll('button')].find(el =>
          el.offsetParent && (/^(✕|×)$/.test(el.textContent.trim()) || /close/i.test(el.getAttribute('aria-label') || '')));
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`).catch(() => null);
      if (x) { await T(x.x, x.y); await sleep(1200); continue; }
    }
    const next = await findBtn(/Next/i).catch(() => null);
    if (next && /tutorial|first visit/i.test(t)) { await T(next.x, next.y); await sleep(1200); continue; }
    return;
  }
}

// ---------- login (the door-fix crew's proven sequence) ----------
async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  const ready = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|Cradle|Colony|World/i.test(t) ? true : null;
  }, 240000, "app ready");
  if (!ready) return false;
  if (await findBtn("World", true).catch(() => null)) return true;
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await T(door.x, door.y); await sleep(2500); t = await bodyText(); }
    if (await findBtn("World", true).catch(() => null)) return true;
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  for (let i = 0; i < 8; i++) {
    t = await bodyText();
    if (/Return to the Cradle/i.test(t)) break;
    const tab = await findBtn("Log In", true).catch(() => null);
    if (tab) await T(tab.x, tab.y);
    await sleep(1500);
  }
  for (let i = 0; i < 6; i++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
    await sleep(500);
    const stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(uname)} && !!p && p.value.length >= 4; })()`).catch(() => false);
    if (stuck) break;
  }
  const submit = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  const inShell = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    if (/Incorrect password|No colony with that name/.test(tt)) return "bad-creds";
    const skip = await findBtn(/Skip to the Cradle/i).catch(() => null) || await findBtn(/SKIP INTRO/i).catch(() => null);
    if (skip) { await T(skip.x, skip.y); await sleep(1500); }
    return (await findBtn("World", true).catch(() => null)) ? true : null;
  }, 120000, "shell after login");
  if (inShell !== true) return false;
  // THE EVERY-LOGIN PROLOGUE (DoorPrologue) stands over the shell
  // until IT is skipped — the diag proved its film IMG eats the
  // Cradle door tap (elementFromPoint = IMG, topIsSelf false) while
  // "Skip to the Cradle" only dismisses the intro layer beneath it.
  // In the harness the narration's autoplay is blocked, so the film
  // never ends on its own. Skip it by its own testid door and PROVE
  // it gone before any ground entry.
  for (let i = 0; i < 12; i++) {
    const gone = await testIdPresent("door-prologue-skip").then(async (has) => {
      if (!has) return true;
      await tapTestId("door-prologue-skip");
      return false;
    }).catch(() => true);
    if (gone) break;
    await sleep(1200);
  }
  return true;
}

async function enterGround() {
  // Already standing on a ground (a held session resumed it)? The
  // pose is the proof — no door hunt needed.
  if ((await seatProbe())?.pose) return true;
  await dismissOverlays();
  const findDoor = async () => {
    const d = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, covered: !!top && top !== e && !e.contains(top), topTag: top ? top.tagName + ' "' + (top.textContent || '').trim().slice(0, 24) + '"' : null }; })()`).catch(() => null);
    if (d) return d;
    return await findBtn(/Step onto the home ground/i).catch(() => null);
  };
  // ROUNDS, dismissal interleaved: the adjutant meet card mounts a
  // beat AFTER the shell stands, so a single dismissal up front
  // misses it and the tap lands on the card (drives 3–4 dumps).
  // Each round: clear what's standing, find the door, refuse to
  // tap a covered door, tap a clear one, give the pose a window.
  let inG = null;
  for (let round = 0; round < 6 && !inG; round++) {
    await dismissOverlays(3);
    const door = await findDoor().catch(() => null);
    if (!door) { await sleep(3000); continue; }
    console.log(`[dg] door tap (round ${round}): covered=${door.covered} top=${door.topTag} at (${Math.round(door.x)},${Math.round(door.y)})`);
    if (door.covered) { await sleep(1500); continue; }
    await T(door.x, door.y);
    inG = await waitFor(async () => (await seatProbe())?.pose ? true : null, 25000, `ground pose (round ${round})`);
  }
  if (!inG) {
    // FAILURE DUMP — what stands on this screen when entry refuses:
    // the door's cover stack, the film, the sheets, the canvases.
    const dump = await evaluate(page, `(() => {
      const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]');
      let stack = null, rect = null;
      if (e) { const r = e.getBoundingClientRect(); rect = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
        stack = document.elementsFromPoint(r.x + r.width/2, r.y + r.height/2).slice(0, 6).map(el => el.tagName + '.' + (el.getAttribute('data-testid') || el.className?.toString().slice(0, 30) || '')); }
      return { rect, stack,
        prologueSkip: !!document.querySelector('[data-testid="door-prologue-skip"]'),
        prologueBegin: !!document.querySelector('[data-testid="door-prologue-begin"]'),
        canvases: document.querySelectorAll('canvas').length,
        groundCanvas: [...document.querySelectorAll('canvas')].some(c => c.__ground),
        text: document.body.innerText.slice(0, 200).replace(/\\n/g, ' | ') };
    })()`).catch((e) => ({ error: String(e).slice(0, 120) }));
    console.log(`[dg] ENTRY FAILURE DUMP: ${JSON.stringify(dump).slice(0, 700)}`);
    await shot("entry-failure");
  }
  if (inG) await sleep(2500); // let the machines spawn + the HUD settle
  return !!inG;
}

// One full ground pass: door audit → window audit → both seats.
async function groundPass(tag, { mountShip = true } = {}) {
  await step(`${tag}.1`, `[${tag}] Machines door stands on the ground, uncovered`, async () => {
    const a = await auditEl("veh-machines-open");
    if (!a.present) return fail("veh-machines-open NOT in the DOM");
    if (!a.inViewport) return fail(`door out of viewport: rect=${JSON.stringify(a.rect)} display=${a.display}`);
    if (!a.topIsSelf) return fail(`door centre covered by ${a.top} (rect=${JSON.stringify(a.rect)})`);
    return pass(`rect=${JSON.stringify(a.rect)} top=${a.top}`);
  });
  await shot(`${tag}-ground`);
  await step(`${tag}.2`, `[${tag}] tapping the Machines door opens the window with both drive doors`, async () => {
    await tapTestId("veh-machines-open");
    const opened = await waitFor(async () => (await testIdPresent("veh-mount-buggy")) ? true : null, 15000, "machines window");
    if (!opened) return fail("veh-mount-buggy never appeared after the door tap");
    // A first-open coach mark may stand over the Drive button
    // (drive 5 pass C: its Got-it at the centre; drive 7 pass A:
    // its text paragraph, mounted a beat after the dismissal).
    // It answers to its own "Got it" — clear and re-audit, thrice.
    let mb = null, ts = null;
    for (let i = 0; i < 3; i++) {
      await dismissOverlays(3);
      mb = await auditEl("veh-mount-buggy");
      ts = await auditEl("veh-take-ship");
      if (mb.inViewport && mb.topIsSelf && ts.present && ts.inViewport && ts.topIsSelf) break;
      await sleep(1200);
    }
    if (!mb.inViewport || !mb.topIsSelf) return fail(`Drive button unusable: inViewport=${mb.inViewport} top=${mb.top}`);
    if (!ts.present) return fail(`Take-ship button ABSENT (mount reads "${mb.text}")`);
    if (!ts.inViewport || !ts.topIsSelf) return fail(`Take-ship button unusable: inViewport=${ts.inViewport} top=${ts.top}`);
    return pass(`drive="${mb.text}" ship="${ts.text}"`);
  });
  await shot(`${tag}-window`);
  await step(`${tag}.3`, `[${tag}] both machines stand by the door (seat probe)`, async () => {
    const s = await seatProbe();
    if (!s) return fail("no seat probe");
    if (!s.buggy) return fail("buggy did not spawn");
    if (!s.ship) return fail("ship did not spawn");
    const db = Math.hypot(s.pose.x - s.buggy.x, s.pose.z - s.buggy.z);
    const ds = Math.hypot(s.pose.x - s.ship.x, s.pose.z - s.ship.z);
    return pass(`buggy ${db.toFixed(1)} m · ship ${ds.toFixed(1)} m · ship mode ${s.ship.mode}`);
  });
  await step(`${tag}.4`, `[${tag}] tap Drive → seated in the buggy`, async () => {
    await dismissOverlays(2);
    await tapTestId("veh-mount-buggy");
    const seated = await waitFor(async () => (await seatProbe())?.mode === "buggy" ? true : null, 12000, "buggy seat");
    if (!seated) return fail(`mode stayed "${(await seatProbe())?.mode}" — veh-note: ${await vehNote()}`);
    return pass(`seat mode buggy · veh-speed visible=${await testIdPresent("veh-speed")}`);
  });
  await shot(`${tag}-seated-buggy`);
  await step(`${tag}.5`, `[${tag}] dismount back to foot`, async () => {
    await tapTestId("veh-dismount");
    const out = await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "foot");
    return out ? pass("mode foot") : fail(`mode="${(await seatProbe())?.mode}"`);
  });
  if (mountShip) {
    await step(`${tag}.6`, `[${tag}] tap Take up → seated in the ship`, async () => {
      if (!(await testIdPresent("veh-take-ship"))) {
        // the window may have closed with the dismount — reopen it
        await tapTestId("veh-machines-open");
        await waitFor(async () => (await testIdPresent("veh-take-ship")) ? true : null, 12000, "window reopen");
      }
      await dismissOverlays(2);
      await tapTestId("veh-take-ship");
      const seated = await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat");
      if (!seated) return fail(`mode stayed "${(await seatProbe())?.mode}" — veh-note: ${await vehNote()}`);
      return pass(`seat mode ship · ship mode ${(await seatProbe())?.ship?.mode}`);
    });
    await shot(`${tag}-seated-ship`);
    await step(`${tag}.7`, `[${tag}] land, then step out of the ship`, async () => {
      // Take-up leaves her FLYING; step-out honestly refuses until
      // she is set down ("Set her down first — land, then step
      // out", drive 5 B.7 — the tap ANSWERING is the law working).
      // Land her by her own control, then step out.
      if (await testIdPresent("veh-land")) {
        await tapTestId("veh-land");
        await waitFor(async () => { const m = (await seatProbe())?.ship?.mode; return m && m !== "flying" ? true : null; }, 20000, "touchdown");
      }
      if (!(await testIdPresent("veh-stepout-ship"))) {
        await tapTestId("veh-machines-open");
        await waitFor(async () => (await testIdPresent("veh-stepout-ship")) ? true : null, 12000, "window reopen");
      }
      await tapTestId("veh-stepout-ship");
      const out = await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 15000, "foot");
      return out ? pass("mode foot") : fail(`mode="${(await seatProbe())?.mode}" — veh-note: ${await vehNote()}`);
    });
  }
}

// ---------- boot ----------
await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[dg] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
console.log("[dg] seeding the returning veteran…");
execFileSync("bun", ["flow-check/dead-glass-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[dg] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.147" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[dg] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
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

await step("0.0", "stamp: /api/health serverBuild == tree HEAD", async () => {
  if (!shellHealth) return fail("health unreachable");
  return shellHealth.serverBuild === EXPECT_BUILD ? pass(`serverBuild=${shellHealth.serverBuild}`) : fail(`serverBuild=${shellHealth.serverBuild} != HEAD ${EXPECT_BUILD}`);
});

const ONLY = process.env.DG_ONLY || ""; // "A" / "B" / "C" — one pass only

// ---------- pass A — 390×844, dials at 1 ----------
await emulate(page, { width: 390, height: 844, dpr: 2.625, mobile: true });
await step("A.0", "[390] login as the returning veteran", async () => (await loginAs("retvet")) ? pass("in shell") : fail("login failed"));
await step("A.0b", "[390] enter the home ground", async () => (await enterGround()) ? pass("on the ground") : fail("ground entry failed"));
if (results.at(-1)?.status === "PASS") await groundPass("A");
if (ONLY === "A") { console.log("\n[dg] ===== SUMMARY (A only) ====="); for (const r of results) console.log(`${r.status.padEnd(7)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`); console.log(`[dg] JS exceptions: ${exceptions.length}`); try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} process.exit(0); }

// ---------- pass B — 720×1640 ----------
await emulate(page, { width: 720, height: 1640, dpr: 2, mobile: true });
await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
await sleep(4000);
await step("B.0", "[720] back in shell + enter the home ground", async () => {
  const inShell = await waitFor(async () => (await findBtn("World", true).catch(() => null)) ? true : null, 60000, "shell");
  if (!inShell && !(await loginAs("retvet"))) return fail("not in shell");
  return (await enterGround()) ? pass("on the ground") : fail("ground entry failed");
});
if (results.at(-1)?.status === "PASS") await groundPass("B");

// ---------- pass C — 390×844 at dials 0.3 / 0.3 ----------
await emulate(page, { width: 390, height: 844, dpr: 2.625, mobile: true });
await step("C.0", "[390 dials 0.3] set dials, re-enter the home ground", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await sleep(3000);
  await evaluate(page, `(() => { try { localStorage.setItem('dse.device.v1', JSON.stringify({ hudScale: 0.3, hudText: 0.3 })); return true; } catch { return false; } })()`);
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await sleep(4000);
  // The language gate re-stands on a fresh load and the shell
  // renders BENEATH it — a "World" match under the gate is not
  // "in shell". Clear the gates first, then judge.
  await dismissOverlays(8);
  const inShell = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    if (/Choose your language/i.test(tt)) { await dismissOverlays(2); return null; }
    return (await findBtn("World", true).catch(() => null)) ? true : null;
  }, 60000, "shell");
  if (!inShell && !(await loginAs("retvet"))) return fail("not in shell");
  return (await enterGround()) ? pass("on the ground") : fail("ground entry failed");
});
if (results.at(-1)?.status === "PASS") await groundPass("C", { mountShip: true });

console.log("\n[dg] ===== SUMMARY =====");
for (const r of results) console.log(`${r.status.padEnd(7)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`[dg] JS exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 5).join(" | ") : ""}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some((r) => r.status === "FAIL") ? 1 : 0);
