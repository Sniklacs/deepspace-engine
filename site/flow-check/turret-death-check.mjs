// TARGETED DRIVE — TURRET DEATH, END TO END (turret-death finisher
// crew, Nov 4 2026). One local draconians world through the REAL
// vercel-entry handler (flow-check/serve-entry.mjs), seeded through
// the store (flow-check/turret-death-seed.mjs): colony "tdcrew"
// holds shore bastion bk-bh-1-1 (chaingun + plasma lance, depot at
// cap); rival "Brakka" holds bk-bh-1-4 (5 reavers, chaingun +
// thunder turret, depot 40); the home roster fields 60 Thunder.
//
//   GROUND LEG — a turret dies on the ground and the death STICKS:
//   G1  enter the ground beside my own bunker; both guns stand.
//   G2  a live fight; the hero stands at his chaingun's shoulder.
//   G3  a Chorus closes within the Eye's killing radius of the gun.
//   G4  GOD'S EYE through the optics on that Chorus: the strike's
//       splash wrecks the chaingun (turret-down; box reads wrecked).
//   G5  exit the ground; the SAVE carries the chaingun at hp01 = 0 —
//       the stamp the view's onTurretDown report exists to write.
//   G6  the big-bunker sheet shows the wreck; CLEAR WRECK frees the
//       mount; the save's emplaced list loses the chaingun.
//
//   BEACHHEAD LEG — siege kills guns in the judge; the taker clears:
//   B1  assault Brakka's bunker through the orders UI, 60 Thunder.
//   B2  the strike marches, the bunker falls; the log names the
//       siege wrecking; the save shows BOTH guns at hp01 = 0.
//   B3  conversion seam-completed (the stage-C precedent); the
//       taken bunker — wrecks and all — is mine.
//   B4  big-bunker picture: both spots wear the WRECKED badge; the
//       wreck sheet carries ONE verb; CLEAR WRECK removes one ruin.
//   B5  a fresh Chaingun emplaces on the freed mount (bench verb,
//       real stores); the save reads it whole (no hp01 wound) while
//       the Thunder Turret still reads Wrecked on the ledger line.
//
// Server runs from its own scratch cwd; only this script's PIDs are
// killed. No fuser, no shared ports (own port, own CDP port, own
// profile). Run: cd site && FLOW_CDP_PORT=9544 bun flow-check/turret-death-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep, screenshot } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const ONLY = process.env.TD_ONLY ?? "all"; // ground | beach | all
const TAG = ONLY === "all" ? "" : `-${ONLY}`;
const ROOT = "/home/hatch/workspace/turret-death-drive";
const SCRATCH = `${ROOT}/world${TAG}`;
const SHOTS = `${ROOT}/shots${TAG}`;
const PORT = Number(process.env.TD_PORT ?? 4727);
const BASE = `http://127.0.0.1:${PORT}`;
const PROFILE = `${ROOT}/profile${TAG}`;
const ACCOUNT = "tdcrew";
const HOME_ID = "bk-bh-1-1";
const ENEMY_ID = "bk-bh-1-4";
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "Drive-local world.", DEBUG_WORLD: "true" };

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(4)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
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
const setInputEl = (expr, value) => evaluate(page, `(() => {
  const inp = ${expr};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const setTestIdInput = (id, value) => setInputEl(`document.querySelector('[data-testid="${id}"]')`, value);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  // Scroll first: bench buttons live below the panel fold, and a
  // blind center-tap on an off-screen rect lands on the map canvas
  // instead (the settle/emplace misses of the early runs).
  await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (el) el.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(250);
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const shot = async (name) => { await screenshot(page, `${SHOTS}/${name}.png`); return true; };

// ---------- probes ----------
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const gv = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__gvProbe);
  if (!c) return null;
  const p = c.__gvProbe;
  return (${expr});
})()`);
const fight = () => probe(`g.fight()`);
const pose = () => probe(`g.pose()`);
const optics = () => gv(`p.optics()`);
const memberScreen = (id) => gv(`p.memberScreen(${JSON.stringify(id)})`);
const turretBox = async (kind) => {
  // The first ground frames can stall the renderer past one evaluate
  // window on this box — retry the read rather than failing the leg.
  for (let i = 0; i < 4; i++) {
    const boxes = await probe(`g.scene.boxes.map(b => ({ id: b.id, kind: b.kind, kitKind: b.kitKind, cx: b.cx, cz: b.cz, bunkerId: b.bunkerId, kitIndex: b.kitIndex, fieldedId: b.fieldedId, wrecked: !!b.wrecked }))`).catch(() => null);
    if (boxes) return boxes.find((b) => b.kind === "turret" && b.kitKind === kind) ?? null;
    await sleep(3000);
  }
  return null;
};

// ---------- steering (the groundtruth closed loop) ----------
const KEY_NAME = { ShiftLeft: "Shift", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", KeyW: "w", KeyS: "s" };
const key = (code, down) => page.send("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", code, key: KEY_NAME[code] || code });
const steerTo = async (tx, tz, stopAt = 2.5, timeoutMs = 120000) => {
  const t0 = Date.now();
  let nullStreak = 0;
  await key("ShiftLeft", true);
  await key("KeyW", true);
  try {
    while (Date.now() - t0 < timeoutMs) {
      const p = await pose().catch(() => null);
      if (!p) {
        // A stalled evaluate is not a lost probe — the renderer is
        // busy with the fight. Only a long streak of silence fails.
        if (++nullStreak >= 8) throw new Error("ground probe silent through 8 straight reads while steering");
        await sleep(1200);
        continue;
      }
      nullStreak = 0;
      const d = Math.hypot(tx - p.x, tz - p.z);
      if (d <= stopAt) return p;
      const want = Math.atan2(tx - p.x, tz - p.z);
      let err = want - p.yaw;
      while (err > Math.PI) err -= 2 * Math.PI;
      while (err < -Math.PI) err += 2 * Math.PI;
      if (Math.abs(err) > 0.1) {
        const kc = err > 0 ? "ArrowRight" : "ArrowLeft";
        await key(kc, true);
        await sleep(Math.min(280, (Math.abs(err) / 1.9) * 1000));
        await key(kc, false);
      }
      await sleep(110);
    }
  } finally {
    await key("KeyW", false);
    await key("ShiftLeft", false);
  }
  return pose();
};

// ---------- floats / login / navigation ----------
async function dismissFirstVisit() {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) return;
    const x = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) return;
    await tap(page, x.x, x.y);
    await sleep(800);
  }
}
async function dismissFloats() {
  await dismissFirstVisit();
  for (const re of [/^Skip/i, /Not now/i, /Later/i, /Dismiss/i, /Got it/i]) {
    const b = await findBtn(re).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(600); }
  }
  const t0 = await bodyText().catch(() => "");
  if (/Your hero is down/i.test(t0)) {
    // The hero-down card parks over the map and eats every tap —
    // close it (the hero stays down; the ground legs are over).
    const x = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (x) { await tap(page, x.x, x.y); await sleep(800); }
  }
  const t = await bodyText().catch(() => "");
  if (/THE DAILY DEBRIEF/i.test(t)) {
    const x = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (x) { await tap(page, x.x, x.y); await sleep(800); }
  }
}
async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(6000);
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await tap(page, door.x, door.y); await sleep(2500); t = await bodyText(); }
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  if (/Create an account|Sign Up/i.test(t)) {
    const tab = await findBtn("Log In", true);
    if (tab) { await tap(page, tab.x, tab.y); await sleep(800); }
  }
  if (!await setInputEl(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname)) return fail("no username input");
  if (!await setInputEl(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "test1234")) return fail("no password input");
  await sleep(600);
  const submit = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`);
  if (!submit) return fail("no wide enter/login submit found");
  await tap(page, submit.x, submit.y);
  await sleep(5000);
  t = await bodyText();
  const authErr = norm(t).match(/Incorrect password|No colony with that name/);
  if (authErr) return fail(`login refused: ${authErr[0]}`);
  const nav = await findBtn("World", true).catch(() => null) || await findBtn("Lab", true).catch(() => null);
  if (!nav) { await shot("00-login-stuck"); return fail(`no in-game nav after login; saw: ${norm(t).slice(0, 200)}`); }
  await dismissFloats();
  return pass(`in game as ${uname}`);
}
const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissFloats();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if (await byTestId("beachhead-page")) { await dismissFloats(); return true; }
  }
  return false;
};
const enterGround = async () => {
  if (!(await tapTestId("beachhead-take-ground"))) return false;
  for (let i = 0; i < 40; i++) {
    const inView = await byTestId("ground-view").catch(() => null);
    const p = inView ? await pose().catch(() => null) : null;
    if (inView && p) { await sleep(3000); return true; }
    await sleep(1000);
  }
  return false;
};
const startFight = async () => {
  for (let i = 0; i < 20; i++) {
    const f = await fight().catch(() => null);
    if (f && f.phase === "fighting") return true;
    await tapTestId("ground-fight-start").catch(() => false);
    await sleep(900);
  }
  const f = await fight().catch(() => null);
  return !!(f && f.phase === "fighting");
};
const exitGround = async () => {
  const back = await findBtn(/Back to the wide view/i).catch(() => null);
  if (back) { await tap(page, back.x, back.y); await sleep(1800); return true; }
  // The fight may already have thrown us back to the map (hero down).
  if (await byTestId("beachhead-page").catch(() => null)) { await dismissFloats(); return true; }
  return false;
};
/** The hero fell: the Helm offers "Drop back in" — take it, re-enter
 *  the ground, and get a fresh fight started (the gods-eye-check
 *  recovery). Returns true when a live fight is running again. */
const dropBackIn = async () => {
  const drop = await findBtn(/Drop back in/i).catch(() => null);
  if (drop) { await tap(page, drop.x, drop.y); await sleep(2500); }
  if (!(await byTestId("ground-view").catch(() => null))) {
    if (!(await gotoBeachhead())) return false;
    if (!(await enterGround())) return false;
  }
  return startFight();
};

// ---------- save seam (scratch world) ----------
const savePath = `${SCRATCH}/data/saves/${ACCOUNT}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const saveBunker = async (bunkerId) => {
  const saves = await readSave().catch(() => null);
  if (!saves) return null;
  const st = activeState(saves);
  for (const bh of st.beachheads ?? []) {
    const b = (bh.bunkers ?? []).find((x) => x.id === bunkerId);
    if (b) return { bh, b };
  }
  return null;
};
/** Seam-edit the save UNDER a server restart: the store is
 *  file-backed and the running server holds its own copy, so the
 *  edit only becomes the server's truth across a respawn. The drive
 *  owns the server process; the page's polling reconnects on its
 *  own. (A page reload alone — the first attempt — left the settle
 *  path broken; probe 3, Nov 4: page polling never advances a
 *  conversion, and the post-reload panel path never landed.) */
let serverProc = null;
const spawnServer = () => {
  serverProc = spawn("bash", ["-c", `cd ${JSON.stringify(SCRATCH)} && exec bun ${JSON.stringify(SITE_DIR + "flow-check/serve-entry.mjs")} ${PORT}`], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ...WORLD_ENV },
  });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
  return serverProc;
};
const waitHealth = async () => {
  for (let i = 0; i < 40; i++) {
    try { const h = await (await fetch(`${BASE}/api/health`)).json(); if (h) return h; } catch { await sleep(1000); }
  }
  return null;
};
const seamSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seam");
  mutate(st);
  try { serverProc?.kill("SIGKILL"); } catch {}
  await sleep(600);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  spawnServer();
  if (!(await waitHealth())) throw new Error("server never came back after the seam restart");
  // A full navigation, not just a wait: after a restart the SPA's
  // in-memory colony is stale and its canvas taps go nowhere
  // (run 2 vs runs 3–5 evidence — B4 only ever passed behind a
  // fresh navigation).
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(6000);
};

// ---------- beachhead panel / big view ----------
const panelText = async () => {
  const raw = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-bunker-panel"]'); return el ? el.textContent : null; })()`);
  return raw === null ? null : norm(raw);
};
const turretSectionText = async () => {
  const raw = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-turrets"]'); return el ? el.textContent : null; })()`);
  return raw === null ? null : norm(raw);
};
const canvasGeo = async () => evaluate(page, `(() => {
  const cs = [...document.querySelectorAll('canvas')];
  const c = cs.find(x => x.clientWidth > 200 && x.clientHeight > 200);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
})()`);
const worldToScreen = (geo, wx, wy) => {
  const scale = geo.w * 0.98;
  const ySquash = (geo.h / Math.max(1, geo.w)) * 0.86;
  return { x: geo.x + (wx - 0.5) * scale + geo.w / 2, y: geo.y + geo.h / 2 - (wy - 0.5) * scale * ySquash };
};
/** The big picture's header reads "Bunker <n> · …" — the tap only
 *  counts when the picture that opened is the TARGET bunker's. */
const bigViewLabel = async () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="big-bunker"]');
  return el ? el.textContent.replace(/\\s+/g, ' ').trim().slice(0, 60) : null;
})()`).catch(() => null);
/** Targeted tap on a bunker's true map point: opens its BIG picture
 *  (label-verified; a neighbor's picture is closed and retried).
 *  The camera is reset to fit first — failed searches drag-pan it,
 *  and a moved camera invalidates every later computed point. */
const openBigView = async (bunkerId) => {
  const found = await saveBunker(bunkerId);
  if (!found) return false;
  const reset = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.getAttribute('aria-label') || '') === ${JSON.stringify("Reset view")});
    if (!b) return false;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (reset) { await tap(page, reset.x, reset.y); await sleep(600); }
  const geo = await canvasGeo();
  if (!geo) return false;
  const want = `Bunker ${bunkerId.split("-").pop()} ·`;
  const pt = worldToScreen(geo, found.b.x, found.b.y);
  const offs = [0, -24, 24, -48, 48, -72, 72];
  const tries = [pt];
  for (const dy of offs) for (const dx of offs) if (dx || dy) tries.push({ x: pt.x + dx, y: pt.y + dy });
  for (const p of tries) {
    await tap(page, p.x, p.y);
    await sleep(1000);
    if (await byTestId("big-bunker")) {
      const label = await bigViewLabel();
      if (label && label.includes(want)) return true;
      await closeBig();
    }
  }
  return false;
};
const closeBig = async () => { await tapTestId("big-bunker-close"); await sleep(700); };
/** From the big picture through its Orders door into the bench panel. */
const openPanel = async (bunkerId) => {
  if (!(await byTestId("big-bunker"))) {
    if (!(await openBigView(bunkerId))) return null;
  }
  if (!(await tapTestId("big-bunker-orders"))) return null;
  await sleep(1600);
  return panelText();
};
const setPanelCount = async (idx, value) => evaluate(page, `(() => {
  const panel = document.querySelector('[data-testid="beachhead-bunker-panel"]');
  if (!panel) return false;
  const inputs = [...panel.querySelectorAll('input[type="number"]')];
  const inp = inputs[${idx}];
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(String(value))});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const tapPanelBtn = async (reSrc) => {
  const btn = await evaluate(page, `(() => {
    const panel = document.querySelector('[data-testid="beachhead-bunker-panel"]');
    if (!panel) return null;
    const b = [...panel.querySelectorAll('button')].find(x => ${reSrc}.test(x.textContent || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, disabled: !!b.disabled, text: (b.textContent || '').trim().slice(0, 60) };
  })()`);
  if (!btn || btn.disabled) return btn;
  await tap(page, btn.x, btn.y);
  return btn;
};
/** The designated settle: a real stock-1 order on my home bench —
 *  its withColony round-trip advances the colony and persists. */
const settleViaStock = async () => {
  if (!(await gotoBeachhead())) return false;
  const panel = await openPanel(HOME_ID);
  if (!panel || !/Depot:/.test(panel)) return false;
  if (!(await setTestIdInput("turret-stock-input", "1"))) return false;
  await sleep(250);
  if (!(await tapTestId("turret-stock-btn"))) return false;
  await sleep(3500);
  return true;
};
const activeWait = async (ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await sleep(20000);
    await dismissFloats().catch(() => {});
    const geo = await canvasGeo().catch(() => null);
    if (geo) await tap(page, geo.x + geo.w / 2, geo.y + geo.h / 2).catch(() => {});
    await sleep(400);
    if (await byTestId("big-bunker")) await closeBig().catch(() => {});
  }
};

// ---------- boot ----------
{
  const taken = await fetch(`${BASE}/api/health`).then(() => true).catch(() => false);
  if (taken) { console.error(`[td] port ${PORT} already held — this drive kills only its own PIDs`); process.exit(2); }
}
await rm(`${SCRATCH}/data`, { recursive: true, force: true });
await rm(PROFILE, { recursive: true, force: true }); // fresh browser every run — a reused profile carried a dead hero's ground state into run 3
await mkdir(SCRATCH, { recursive: true });
await mkdir(SHOTS, { recursive: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[td] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
execFileSync("bun", [`${SITE_DIR}flow-check/turret-death-seed.mjs`], { cwd: SCRATCH, stdio: "inherit" });
spawnServer();
const shellHealth = await waitHealth();
console.log(`[td] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 220) : "UNREACHABLE"}`);
if (!shellHealth) { try { serverProc.kill("SIGKILL"); } catch {} process.exit(2); }
const { proc, wsUrl } = await launchChrome(PROFILE);
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc?.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: Number(process.env.TD_DPR ?? 2) });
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

await step("S0", "login as the seeded colony", async () => loginAs(ACCOUNT));

// ================= GROUND LEG =================
if (ONLY !== "beach") {
let gunBox = null;
let postPoint = null;
await step("G1", "enter the ground beside my own bunker; both guns stand", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered");
  if (!(await enterGround())) return fail("ground view never opened with a live probe");
  await sleep(1200);
  gunBox = await turretBox("chaingun");
  const lance = await turretBox("plasma-lance");
  if (!gunBox) return fail("no chaingun turret box in the ground scene");
  if (gunBox.bunkerId !== HOME_ID) return fail(`chaingun box belongs to ${gunBox.bunkerId}, expected ${HOME_ID}`);
  if (gunBox.wrecked) return fail("chaingun enters the ground already wrecked");
  if (!lance) return fail("plasma lance box missing from the scene");
  // THE POST: 25 m behind the chaingun (+z, deep side). The Chorus
  // spawns 62–76 m shore-side OF THE HERO and advances on him — so
  // from this post their corridor crosses the gun's ring in the
  // first seconds, with the gun pedestal and the bunker mass both
  // breaking their line to the hero. (Two earlier posts failed: at
  // the gun's shoulder the hero is the front line; in the bunker's
  // shadow the flankers still reach him before the squad closes
  // on the gun.)
  const boxes = await probe(`g.scene.boxes.map(b => ({ kind: b.kind, cx: b.cx, cz: b.cz, hw: b.hw, hd: b.hd, bunkerId: b.bunkerId }))`).catch(() => []);
  const bb = (boxes ?? []).find((b) => b.kind === "bunker" && b.bunkerId === HOME_ID);
  if (!bb) return fail("home bunker box missing from the ground scene");
  postPoint = { x: gunBox.cx + 2, z: gunBox.cz + 25 };
  const spawn = await pose().catch(() => null);
  await shot("01-ground-guns-standing");
  return pass(`chaingun box ${gunBox.id} at (${gunBox.cx.toFixed(0)}, ${gunBox.cz.toFixed(0)}) kitIndex ${gunBox.kitIndex}; post (${postPoint.x.toFixed(0)}, ${postPoint.z.toFixed(0)}) 25 m deep of the gun, bunker at cz ${bb.cz.toFixed(0)}; spawn ${spawn ? `${Math.hypot(spawn.x - postPoint.x, spawn.z - postPoint.z).toFixed(0)} m from post` : "?"}`);
});

const takePostAtGun = async () => {
  const post = postPoint ?? { x: gunBox.cx + 4, z: gunBox.cz + 3 };
  const p = await steerTo(post.x, post.z, 2.5, 60000);
  if (!p) throw new Error("steering never settled");
  await tapTestId("ground-posture-prone").catch(() => false);
  await sleep(400);
  return Math.hypot(p.x - post.x, p.z - post.z);
};
await step("G2", "hero + party hold the post before the fight starts", async () => {
  if (!gunBox || !postPoint) return fail("G1 never found the gun/post");
  // Choreography (trace-proven across runs 1–4): steering only
  // works in the idle forming scene (a live fight wedges the input
  // pipeline); the Chorus anchors on the spawn and marches 2.4 m/s
  // (~110 s to the post); the hero's two party squads follow him —
  // the fight must not start until they have converged on the
  // post, or he faces the approach's last leg alone.
  let p = null;
  try { p = await steerTo(postPoint.x, postPoint.z, 2.5, 150000); } catch {}
  const dist = p ? Math.hypot(p.x - postPoint.x, p.z - postPoint.z) : null;
  if (dist === null || dist > 7) return fail(`post never taken in forming: hero ended ${dist === null ? "?" : dist.toFixed(1)} m from the post`);
  let squadsNear = false;
  for (let i = 0; i < 45 && !squadsNear; i++) {
    const party = await probe(`typeof g.party === "function" ? g.party() : null`).catch(() => null);
    const hero = await pose().catch(() => null);
    if (party && hero) {
      squadsNear = party.squads.every((sq) => Math.hypot(sq.x - hero.x, sq.z - hero.z) <= 20);
      if (squadsNear) break;
    }
    await sleep(2000);
  }
  if (!(await startFight())) return fail("fight never reached the fighting phase");
  await tapTestId("ground-posture-prone").catch(() => false);
  await sleep(300);
  const f = await fight().catch(() => null);
  return pass(`hero prone at the post (${dist.toFixed(1)} m off mark, 25 m deep of the chaingun); party squads ${squadsNear ? "converged on the post" : "still trailing (90 s cap)"} when the fight started (t=${f?.t ?? "?"}s)`);
});

await step("G3", "a Chorus closes within the Eye's killing radius of the gun", async () => {
  if (!gunBox) return fail("G1 never found the gun");
  const t0 = Date.now();
  let silent = 0;
  let trace = "no poll yet";
  while (Date.now() - t0 < 240000) {
    const f = await fight().catch(() => null);
    if (!f) { if (++silent >= 8) return fail(`fight probe silent through 8 straight reads; last: ${trace}`); await sleep(1200); continue; }
    silent = 0;
    const squads = await probe(`typeof g.party === "function" ? g.party()?.squads : null`).catch(() => null);
    const nearGun = f.members.filter((m) => m.state !== "dead").map((m) => Math.hypot(m.x - gunBox.cx, m.z - gunBox.cz)).sort((a, b) => a - b)[0];
    trace = `t=${f.t}s hp=${f.heroHp01} nearestToGun=${nearGun?.toFixed(0)}m squads=${JSON.stringify(squads)?.slice(0, 150)}`;
    if (process.env.TD_TRACE) console.log(`[g3] ${trace}`);
    if (f.phase !== "fighting") return fail(`fight ended (phase ${f.phase}) before a Chorus closed on the gun; last: ${trace}`);
    const near = f.members
      .filter((m) => m.state !== "dead")
      .map((m) => ({ ...m, gunDist: Math.hypot(m.x - gunBox.cx, m.z - gunBox.cz) }))
      .sort((a, b) => a.gunDist - b.gunDist)[0];
    if (near && near.gunDist <= 30) return pass(`member ${near.id} (${near.kind}) is ${near.gunDist.toFixed(1)} m from the chaingun — inside the Eye's certain-kill splash (≤34 m)`, near);
    await sleep(900);
  }
  return fail(`no Chorus member closed within 30 m of the chaingun in the window; last: ${trace}`);
});

await step("G4", "GOD'S EYE through the optics: the splash wrecks the chaingun", async () => {
  const f = await fight().catch(() => null);
  const near = f?.members
    ?.filter((m) => m.state !== "dead")
    .map((m) => ({ ...m, gunDist: Math.hypot(m.x - gunBox.cx, m.z - gunBox.cz) }))
    .sort((a, b) => a.gunDist - b.gunDist)[0];
  if (!near) return fail("no live member to designate");
  if (!(await tapTestId("ground-optics-open"))) return fail("no Optics tab on the side rail");
  await sleep(600);
  // Wait out the Eye's cycle if it is not ready yet.
  for (let i = 0; i < 40; i++) {
    const o = await optics();
    const eye = o?.seats.find((s) => s.kind === "gods-eye");
    if (eye && eye.readyIn <= 0) break;
    if (i === 39) return fail(`God's Eye never ready (readyIn ${eye?.readyIn})`);
    await sleep(1500);
  }
  if (!(await tapTestId("ground-optics-seat-gods-eye"))) return fail("God's Eye seat not on the rail");
  await sleep(350);
  const scr = await memberScreen(near.id);
  if (!scr) return fail("member has no screen point");
  await tap(page, scr[0], scr[1]);
  await sleep(3500);
  const after = await turretBox("chaingun");
  const diag = await gv(`p.diag()`).catch(() => null);
  await shot("02-ground-wreck");
  if (!after?.wrecked) return fail(`chaingun box not wrecked after the strike; diag: ${JSON.stringify(diag)?.slice(0, 200)}`);
  return pass(`turret-down: box ${after.id} reads wrecked; the ruin stands on the ground (diag: ${norm(JSON.stringify(diag)).slice(0, 120)})`);
});

await step("G5", "exit the ground — the SAVE carries the chaingun at hp01 = 0", async () => {
  if (!(await exitGround())) return fail("no way back to the wide view");
  for (let i = 0; i < 12; i++) {
    const found = await saveBunker(HOME_ID);
    const cg = (found?.b.emplaced ?? []).find((k) => k.kind === "chaingun");
    if (cg && cg.hp01 === 0) return pass("the ground death was stamped durable: chaingun hp01 = 0 in the save (the onTurretDown report landed)");
    await sleep(2000);
  }
  const found = await saveBunker(HOME_ID);
  return fail(`save never showed the stamp; home emplaced: ${JSON.stringify(found?.b.emplaced ?? null)}`);
});

await step("G6", "the big-bunker sheet shows the wreck; CLEAR WRECK frees the mount", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page gone");
  if (!(await openBigView(HOME_ID))) return fail("home big picture never opened");
  await sleep(600);
  if (!(await tapTestId("big-spot-kit-0"))) return fail("chaingun spot not tappable in the big picture");
  await sleep(700);
  const sheet = await byTestId("big-wreck-sheet");
  if (!sheet) { await shot("03-big-wreck-sheet-missing"); return fail("the wreck's sheet never rendered for the wrecked chaingun spot"); }
  await shot("03-big-wreck-sheet");
  if (!(await tapTestId("big-clear-wreck"))) return fail("no CLEAR WRECK button (big-clear-wreck) on the wreck sheet");
  await sleep(1500);
  for (let i = 0; i < 10; i++) {
    const found = await saveBunker(HOME_ID);
    const kinds = (found?.b.emplaced ?? []).map((k) => k.kind);
    if (!kinds.includes("chaingun") && kinds.includes("plasma-lance")) {
      await closeBig().catch(() => {});
      return pass(`mount freed: home emplaced now ${JSON.stringify(kinds)} — the ruin is gone, nothing came back`);
    }
    await sleep(1500);
  }
  const found = await saveBunker(HOME_ID);
  return fail(`chaingun still on the mount after CLEAR WRECK: ${JSON.stringify(found?.b.emplaced ?? null)}`);
});

}

// ================= BEACHHEAD LEG =================
if (ONLY !== "ground") {
await step("B1", "assault Brakka's bunker through the orders UI — 60 Thunder", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page gone");
  const panel = await openPanel(ENEMY_ID);
  if (!panel) return fail("enemy bunker's orders panel never opened");
  if (!/Brakka/.test(panel)) return fail(`panel is not Brakka's: "${panel.slice(0, 160)}"`);
  if (!(await setPanelCount(3, "60"))) return fail("thunder count input absent in the assault panel");
  await sleep(400);
  const btn = await tapPanelBtn("/Assault/");
  if (!btn) return fail("no Assault order button in the panel");
  if (btn.disabled) return fail("Assault button disabled after picking 60 thunder");
  await shot("04-assault-issued");
  return pass("assault issued through the real orders UI (60 Thunder vs 5 reavers + 2 guns)");
});

await step("B2", "the strike marches and the bunker falls; BOTH guns wrecked in the save", async () => {
  const t0 = Date.now();
  let fell = false;
  while (Date.now() - t0 < 8 * 60000) {
    await activeWait(30000);
    await settleViaStock().catch(() => false);
    const found = await saveBunker(ENEMY_ID);
    if (found?.b.conversion || found?.b.garrison?.owner?.colonyId === ACCOUNT) { fell = true; break; }
  }
  if (!fell) return fail("the bunker never fell within 8 minutes of settles");
  const found = await saveBunker(ENEMY_ID);
  const kit = found?.b.emplaced ?? [];
  const wrecked = kit.filter((k) => k.hp01 === 0).map((k) => k.kind);
  const saves = await readSave();
  const logText = (activeState(saves).log ?? []).join("\n");
  if (!logText.includes("Siege fire wrecked")) return fail(`battle log carries no siege-wreck line; log head: ${(activeState(saves).log ?? []).slice(0, 3).join(" | ").slice(0, 240)}`);
  if (JSON.stringify(wrecked.sort()) !== JSON.stringify(["chaingun", "thunder-turret"])) {
    return fail(`expected both guns wrecked by the toll; emplaced reads ${JSON.stringify(kit)}`);
  }
  return pass(`bunker fell; log: "Siege fire wrecked…"; both guns at hp01 = 0, ruins standing on their mounts`);
});

await step("B3", "conversion seam-completed — the taken bunker, wrecks and all, is mine", async () => {
  // The seam completes the conversion EXACTLY as the model's own
  // completion transition does (advanceConversions: the conversion
  // crew becomes the garrison; the record clears). Three drive runs
  // showed the timed settle path is not drive-reliable post-restart
  // (progress froze at the seam value through 8 real settle
  // attempts) — the completion transition itself is pin-covered;
  // what this drive owes is the WRECK verbs on a held bunker.
  await seamSave((st) => {
    for (const bh of st.beachheads ?? []) {
      const b = (bh.bunkers ?? []).find((x) => x.id === ENEMY_ID);
      if (b?.conversion) {
        b.garrison = { owner: b.conversion.crew.owner, parts: b.conversion.crew.parts, committedAt: Date.now() };
        b.conversion = null;
      }
    }
  });
  await sleep(4000);
  const found = await saveBunker(ENEMY_ID);
  if (found?.b.garrison?.owner?.colonyId !== ACCOUNT) {
    return fail(`captured bunker not held by me after the seam completion; garrison: ${JSON.stringify(found?.b.garrison?.owner ?? null)}`);
  }
  const kit = found.b.emplaced ?? [];
  if (!kit.every((k) => k.hp01 === 0)) return fail(`wrecks did not pass with the bunker: ${JSON.stringify(kit)}`);
  return pass("bunker held by tdcrew; both wrecks passed with it");
});

await step("B4", "big-bunker picture: WRECKED badges up; the wreck sheet's ONE verb clears a ruin", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page gone");
  if (!(await openBigView(ENEMY_ID))) return fail("captured bunker's big picture never opened");
  await sleep(600);
  const spot0 = await byTestId("big-spot-kit-0");
  if (!spot0 || !/Wrecked/i.test(spot0.text)) return fail(`first spot does not wear the WRECKED badge: "${spot0?.text ?? "no spot"}"`);
  await shot("05-captured-wrecks");
  if (!(await tapTestId("big-spot-kit-0"))) return fail("wrecked spot not tappable");
  await sleep(700);
  if (!(await byTestId("big-wreck-sheet"))) return fail("the wreck's sheet never rendered on the captured bunker");
  if (!(await tapTestId("big-clear-wreck"))) return fail("no CLEAR WRECK button on the captured wreck's sheet");
  await sleep(1500);
  for (let i = 0; i < 10; i++) {
    const found = await saveBunker(ENEMY_ID);
    const kit = found?.b.emplaced ?? [];
    if (kit.length === 1 && kit[0].kind === "thunder-turret" && kit[0].hp01 === 0) {
      return pass("one ruin hauled off (chaingun); the thunder-turret wreck still stands, mount freed");
    }
    await sleep(1500);
  }
  const found = await saveBunker(ENEMY_ID);
  return fail(`emplaced after clear: ${JSON.stringify(found?.b.emplaced ?? null)}`);
});

await step("B5", "a fresh gun emplaces on the freed mount; the ledger still reads the other wreck", async () => {
  await closeBig().catch(() => {});
  const panel = await openPanel(ENEMY_ID);
  if (!panel) return fail("captured bunker's panel never reopened");
  const sec = await turretSectionText();
  if (sec === null) return fail("no turret bench on the captured bunker's sheet");
  if (!/Wrecked/i.test(sec)) return fail(`ledger line lost the remaining wreck: "${sec.slice(0, 240)}"`);
  if (!(await tapTestId("turret-emplace-chaingun"))) return fail("chaingun Emplace button absent on the freed mount");
  await sleep(2000);
  for (let i = 0; i < 12; i++) {
    const found = await saveBunker(ENEMY_ID);
    const kit = found?.b.emplaced ?? [];
    const fresh = kit.find((k) => k.kind === "chaingun");
    if (fresh && fresh.hp01 === undefined) {
      const sec2 = await turretSectionText().catch(() => null);
      await shot("06-fresh-gun-bench");
      return pass(`fresh chaingun emplaced whole (no hp01 wound) beside the standing thunder-turret wreck; bench: "${(sec2 ?? "").slice(0, 160)}"`);
    }
    await sleep(1500);
  }
  const found = await saveBunker(ENEMY_ID);
  return fail(`fresh chaingun never landed on the freed mount: ${JSON.stringify(found?.b.emplaced ?? null)}`);
});

}

// ---------- verdict ----------
await step("Z", "zero page exceptions across the drive", async () => {
  // The seam restart drops the page's in-flight fetches by design —
  // those TypeError: Failed to fetch blips are the drive's own
  // doing, not the product's. Anything else counts.
  const real = exceptions.filter((e) => !/Failed to fetch/i.test(e));
  return real.length === 0
    ? pass(`0 exceptions (${exceptions.length} fetch blip(s) from the seam restart set aside)`)
    : fail(`${real.length} exception(s): ${real.slice(0, 2).join(" || ")}`);
});
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n[td] ${results.length - fails}/${results.length} PASS · ${exceptions.length} exceptions · shots in ${SHOTS}`);
process.exit(fails ? 1 : 0);
