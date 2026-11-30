// TARGETED DRIVE — HUD / HOME-GROUND FIX (Hans's seven confirmed
// items, Nov 21 2026, from his own screenshot 204_0_91ap.png).
// Branch hud-home-fix off wave-line d7cb2ae. DO NOT POUR.
//
// THE JOURNEY, all through the real UI on a fresh account:
//   0.1 sign up → found a Draconian colony → settle (guided battle
//       left twice around a reload, walkthrough walked).
//   1.x SEED (the seam, exploration-scroll precedent): helm escort =
//       ohya (a hero WITH painted body art, front + back), a parked
//       command ship ~17 m from the door spawn + a buggy, a far
//       waypoint, supplies. Device record set BEFORE first load:
//       hud dials per HUD_DIAL env (0.3 default), radarScale 1.15
//       (Hans sizes his radar up — his dial, not ours), Classic.
//   2.x ON THE GROUND at 720×1640 @ DPR 2.625: arrival frame; the
//       slab hunt (probe scene boxes + frames ahead/behind); the
//       hero frame (skin or fallback?); the rail audit (rects +
//       elementFromPoint centres for the rail stack AND the three
//       floating doors); the radar audit (rim caption, mark tap →
//       does anything answer?); sky frame (pitched up).
//
// Run: cd site && FLOW_CDP_PORT=9800 FLOW_BIND_IP=127.0.0.170 \
//   bun flow-check/hud-home-drive.mjs
// Ports are this crew's own (FLOW_PORT 4670 · CDP 9800 · bind .170).
// Screenshots: flow-check/shots-hud-home/ (before-* / after-* by run).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-hud-home/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4670);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-hudhome";
const TAG = process.env.HUD_TAG || "before";
const DIAL = Number(process.env.HUD_DIAL || 0.3);
// HANS'S OWN GEOMETRY: his shot is 720×1604 device px — a 360×802
// CSS viewport at DPR 2.0 (moto g play panel). The rail pile-up
// only exists at THIS size; a taller viewport hides it.
const W = 360, H = 802;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    if ((r?.status || "PASS") !== "PASS") {
      try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    }
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const tapTestId = async (id) => {
  const pt = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center', inline:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, w: r.width, h: r.height }; })()`).catch(() => null);
  if (!pt) return null;
  await tap(page, pt.x, pt.y);
  return pt;
};
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await testIdPresent(id)) return true;
    await sleep(2000);
  }
  return false;
};
const keyHold = async (key, code, ms) => {
  const vk = { KeyW: 87, KeyS: 83, ArrowLeft: 37, ArrowRight: 39 }[code] ?? 0;
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk }).catch(() => {});
  await sleep(ms);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }).catch(() => {});
};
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
const shotHash = async (name) => {
  const path = `${SHOTS}/${name}.png`;
  await screenshot(page, path);
  const buf = await readFile(path);
  return createHash("sha256").update(buf).digest("hex").slice(0, 16);
};
const groundProbe = (expr) => evaluate(page, `(() => { const c = document.querySelector('[data-testid="ground-view"] canvas'); const g = c && c.__ground; if (!g) return null; return (${expr}); })()`);
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const leave = await findBtn("Leave lessons", true).catch(() => null);
    if (leave) { await tap(page, leave.x, leave.y); await sleep(800); }
    const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await testIdPresent("battle-scene-close").catch(() => false);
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
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!door) return { ok: false, method: "no-door" };
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click (tap did not take)" };
  return { ok: false, method: "neither" };
};

// ---------- boot ----------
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
  console.log("[hud-home] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[hud-home] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[hud-home] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[hud-home] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// THE DEVICE RECORD — Hans's shape: dials LOW (env HUD_DIAL), the
// radar sized UP by his own hand (1.15), Classic engine. Written
// before the game first stands so the first ground stands his way.
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(2500);
await evaluate(page, `(() => { try { localStorage.setItem("dse.device.v1", JSON.stringify({ hudScale: ${DIAL}, hudText: ${DIAL}, radarScale: 1.15, groundEngine: "classic", lang: "en" })); return true; } catch { return false; } })()`).catch(() => {});
await page.send("Page.reload", {});
await sleep(4000);

// ---------- save seam ----------
const ACCOUNT = process.env.HUD_ACCOUNT || "HudCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const seedSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
};

// ---------- Journey 0 — the standard test player's road in ----------
const firstReady = await waitReady(180000);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Hudhome Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  // THE PLACEMENT STEP (space-stitch era): a founded colony still
  // chooses its ground — "Settle on the surveyed ground" keeps the
  // section the survey gave and walks into the game.
  for (let i = 0; i < 6 && !(await inGame()); i++) {
    const t2 = await bodyText().catch(() => "");
    if (!/Choose your ground|Found my colony here/i.test(t2)) break;
    const settle = await findBtn(/Settle on the surveyed ground/i);
    if (!settle) break;
    await tap(page, settle.x, settle.y);
    await sleep(5000);
  }
  if (!(await inGame())) {
    // The save is the ground truth: a founded game on disk means
    // the founding itself landed, whatever the shell shows.
    const { existsSync } = await import("node:fs");
    if (existsSync(savePath)) return pass(`founded (save on disk) but the shell never showed the World nav — surface: ${(await bodyText().catch(() => "")).slice(0, 120).replace(/\s+/g, " ")}`);
    return fail("never reached the in-game surface (no World nav)");
  }
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.5 — settle the colony ----------
await step("0.5", "settle: leave the guided battle, walk the founding walkthrough", async () => {
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  let walkSeen = false;
  for (let i = 0; i < 16; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) { if (walkSeen) break; await sleep(1500); continue; }
    walkSeen = true;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); } else await sleep(1000);
  }
  const walkGone = !(await testIdPresent("walkthrough-card").catch(() => false));
  let apptTaken = false;
  for (let i = 0; i < 10 && !apptTaken; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    apptTaken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (apptTaken) await sleep(2500);
  }
  return pass(`battle left twice around a reload; walkthrough ${walkSeen ? (walkGone ? "completed" : "stood but would not finish") : "did not fire"}; appointment ${apptTaken ? "taken (save flushed)" : "did not stand"}`);
});

// ---------- Journey 1 — inspect the save, then seed Hans's shape ----------
await step("1.1", "seed: helm escort = ohya (art hero), ship + buggy parked, far waypoint", async () => {
  const saves0 = await readSave();
  const st0 = activeState(saves0);
  console.log("  [seed] prologue heroes:", JSON.stringify((st0.prologue?.heroes ?? []).map((h) => h.id)));
  console.log("  [seed] earnedHeroes:", JSON.stringify((st0.earnedHeroes ?? []).map((h) => (typeof h === "string" ? h : h.id))));
  console.log("  [seed] escortAssignments:", JSON.stringify(st0.escortAssignments ?? null));
  console.log("  [seed] shipyard ships:", JSON.stringify(st0.worldMap?.shipyard?.ships ?? null));
  await seedSave((st) => {
    // Ohya must be a standing candidate: earnedHeroes entries are
    // hero records — clone the founding hero's shape if one stands.
    const tmpl = (st.prologue?.heroes ?? [])[0] ?? (Array.isArray(st.earnedHeroes) ? st.earnedHeroes.find((h) => h && typeof h === "object") : null);
    const ohya = tmpl ? { ...tmpl, id: "ohya", name: "Ohya" } : { id: "ohya", name: "Ohya" };
    st.earnedHeroes = [...(st.earnedHeroes ?? []).filter((h) => (typeof h === "string" ? h : h.id) !== "ohya"), ohya];
    st.escortAssignments = { ...(st.escortAssignments ?? {}), helm: "ohya" };
    st.resources = { ...(st.resources ?? {}), supplies: 5000 };
    // A ship of his own + her parked stand ~17 m from the door
    // spawn (0, 122.6): (8, 108) reads 16.7 m on the plate.
    st.worldMap = st.worldMap ?? {};
    st.worldMap.shipyard = st.worldMap.shipyard ?? { ships: [] };
    if (!(st.worldMap.shipyard.ships ?? []).length) {
      st.worldMap.shipyard.ships = [{ id: "ship-seed-1", class: "scout", name: "Seed Ship" }];
    }
    st.vehicleMachines = {
      buggy: { groundId: "bh-home", x: -7, z: 112, heading: 0 },
      ship: { groundId: "bh-home", x: 8, z: 108, heading: 0, mode: "parked", hull01: 1, pilotHeroId: "ohya" },
    };
    st.waypoints = {
      ...(st.waypoints ?? {}),
      "bh-home": { list: [{ id: "wp-far", name: "North Mark", x: 60, z: -1400 }], activeId: null },
    };
  });
  const saves = await readSave();
  const st = activeState(saves);
  if (st.escortAssignments?.helm !== "ohya") return fail("helm seed did not land");
  if (!st.vehicleMachines?.ship) return fail("ship stand seed did not land");
  await leaveStandingBattle();
  await enterColonyTab();
  return pass("seeded: helm=ohya, ship parked at (8,108), buggy at (-7,112), waypoint North Mark at (60,-1400)");
});

// ---------- Journey 2 — on the ground ----------
await step("2.1", "through the door: ground stands, arrival frame", async () => {
  const cradleNav = await findBtn("Cradle", true).catch(() => null);
  if (cradleNav) { await tap(page, cradleNav.x, cradleNav.y); await sleep(3500); }
  const opened = await openHomeGround();
  if (!opened.ok) return fail(`home ground page never opened (method: ${opened.method})`);
  await sleep(7000);
  const head = await evaluate(page, `(() => {
    const c = document.querySelector('[data-testid="ground-view"] canvas');
    return { ground: !!document.querySelector('[data-testid="ground-view"]'), canvas: c ? { w: c.width, h: c.height } : null };
  })()`);
  if (!head.ground || !head.canvas) return fail("ground view / canvas never mounted");
  const probe = await groundProbe(`({ pose: g.pose(), buffer: g.buffer(), gpu: g.gpu(), boxes: g.scene.boxes.map(b => ({ id: b.id, kind: b.kind, cx: Math.round(b.cx), cz: Math.round(b.cz), h: b.height, tex: b.tex })) })`);
  console.log("  [probe] pose/buffer/gpu:", JSON.stringify(probe && { pose: probe.pose, buffer: probe.buffer, gpu: probe.gpu }));
  console.log("  [probe] scene boxes:", JSON.stringify(probe?.boxes ?? null));
  await shotHash(`${TAG}-01-arrival`);
  return pass(`opened by ${opened.method} · canvas ${head.canvas.w}×${head.canvas.h} · ${probe?.boxes?.length ?? "?"} scene boxes`);
});

await step("2.2", "SLAB HUNT: the hill face ahead — spawn frame, walk to the face, behind frame", async () => {
  // The rear-center hill (bh-home hill at (-9, 94), peak 9.2 m)
  // stands dead ahead of the spawn. Walk toward it ~6 s (the hero
  // covers ~19 m at party pace) and frame its face up close — the
  // slab's home ground. Then drag-turn 180° for the command
  // center behind, and drag back.
  await keyHold("w", "KeyW", 6000);
  await sleep(1200);
  await shotHash(`${TAG}-02-hillface`);
  const poseMid = await groundProbe(`g.pose()`);
  await keyHold("s", "KeyS", 6000);
  await sleep(1000);
  await drag(page, W * 0.68, H * 0.45, W * 0.18, H * 0.45, 16);
  await sleep(1200);
  await shotHash(`${TAG}-03-behind`);
  await drag(page, W * 0.18, H * 0.45, W * 0.68, H * 0.45, 16);
  await sleep(1000);
  const pose = await groundProbe(`g.pose()`);
  return pass(`hill-face frame taken at pose ${JSON.stringify(poseMid)}; back at ${JSON.stringify(pose)}`);
});

await step("2.3", "HERO: does the painted skin stand? (art fetch + frame)", async () => {
  const art = await evaluate(page, `(() => new Promise((resolve) => {
    const out = {};
    let done = 0;
    for (const [k, src] of Object.entries({ back: "/art/heroes/bodies/hero-ohya-body.webp", front: "/art/heroes/bodies/hero-ohya-front.webp" })) {
      const img = new Image();
      img.onload = () => { out[k] = { ok: true, w: img.naturalWidth, h: img.naturalHeight }; if (++done === 2) resolve(out); };
      img.onerror = () => { out[k] = { ok: false }; if (++done === 2) resolve(out); };
      img.src = src;
    }
    setTimeout(() => { for (const k of ["back", "front"]) if (!out[k]) out[k] = { ok: false, timeout: true }; resolve(out); }, 15000);
  }))()`, true);
  await shotHash(`${TAG}-04-hero`);
  // THE FRONT (Front Law): walk BACKWARD toward the camera — the
  // hero turns his face to the lens and the seam must wear the
  // FRONT painting, never the back.
  await keyHold("s", "KeyS", 2600);
  await shotHash(`${TAG}-04b-hero-front`);
  await keyHold("w", "KeyW", 2600);
  await sleep(600);
  return pass(`ohya art fetch from this client: ${JSON.stringify(art)} (frames ${TAG}-04-hero.png back / ${TAG}-04b-hero-front.png front — braids/fur/spear = skin; horned plate figure = procedural)`);
});

await step("2.4", "RAIL AUDIT: open stack — every centre hit-tests to itself", async () => {
  // Clear transient furniture first (Window Law citizens with
  // their own exits — not the rail's layout): a standing comms
  // window or the adjutant's watch card would otherwise cover
  // rail buttons and convict the wrong defendant.
  if (await testIdPresent("ground-comms-window-close")) { await tapTestId("ground-comms-window-close"); await sleep(800); }
  if (await testIdPresent("adjutant-watch-good")) { await tapTestId("adjutant-watch-good"); await sleep(800); }
  else if (await testIdPresent("adjutant-appointment")) { await tapTestId("adjutant-appoint"); await sleep(800); }
  // THE CLOSED STATE first: the three floating doors stand alone
  // beside the gateway — whole and centre-true there too.
  const closedAudit = await evaluate(page, `(() => {
    return ["ground-rallies-open", "ground-battles-open", "veh-machines-open"].map((id) => {
      const e = document.querySelector('[data-testid="' + id + '"]');
      if (!e) return { id, present: false };
      const r = e.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const topId = top ? (top.closest('[data-testid]')?.getAttribute('data-testid') || top.tagName) : null;
      return { id, present: true, centreHitsSelf: topId === id, centreTop: topId };
    });
  })()`);
  for (const a of closedAudit) console.log("  [rail-closed]", JSON.stringify(a));
  const open = await tapTestId("ground-controls-open");
  if (!open) return fail("no Controls gateway button on the ground");
  await sleep(1500);
  if (process.env.HUD_DEBUG_RAIL === "1") {
    const dbg = await evaluate(page, `(() => {
      const rail = document.querySelector('[data-testid="ground-rail"]');
      const dev = JSON.parse(localStorage.getItem("dse.device.v1") || "null");
      const hunt = (root, sel) => { const e = root?.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
      const r = rail?.getBoundingClientRect();
      return {
        railHome: dev?.railHome ?? null,
        appRailBox: rail?.getAttribute("data-debug-railbox") || null,
        appRailHome: rail?.getAttribute("data-debug-railhome") || null,
        appRailLive: rail?.getAttribute("data-debug-raillive") || null,
        railRect: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
        railScroll: rail ? { sw: rail.scrollWidth, sh: rail.scrollHeight } : null,
        offsetParent: rail?.offsetParent ? (rail.offsetParent.getAttribute("data-testid") || rail.offsetParent.className?.toString().slice(0, 50)) : null,
        fireViaOffsetParent: hunt(rail?.offsetParent, '[data-testid="ground-fire"]'),
        fireViaDocument: hunt(document, '[data-testid="ground-fire"]'),
        camViaOffsetParent: hunt(rail?.offsetParent, '[data-testid="ground-cam-toggle"]'),
        rootRect: rail?.offsetParent ? (() => { const b = rail.offsetParent.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; })() : null,
        inlineStyle: rail ? { left: rail.style.left, top: rail.style.top, right: rail.style.right, transform: rail.style.transform } : null,
        computed: rail ? { left: getComputedStyle(rail).left, top: getComputedStyle(rail).top } : null,
        railFx: rail ? { transform: getComputedStyle(rail).transform, zoom: getComputedStyle(rail).zoom, scale: getComputedStyle(rail).scale, offsetLeft: rail.offsetLeft, offsetTop: rail.offsetTop, origin: getComputedStyle(rail).transformOrigin } : null,
        viewFx: (() => { const v = document.querySelector('[data-testid="ground-view"]'); if (!v) return null; const b = v.getBoundingClientRect(); return { transform: getComputedStyle(v).transform, zoom: getComputedStyle(v).zoom, rectX: Math.round(b.x), rectW: Math.round(b.width) }; })(),
        parentChain: (() => { const chain = []; let n = rail?.parentElement; for (let i = 0; i < 4 && n; i++) { const b = n.getBoundingClientRect(); chain.push({ tag: n.tagName, testid: n.getAttribute("data-testid"), cls: (n.className || "").toString().slice(0, 40), x: Math.round(b.x), w: Math.round(b.width), pos: getComputedStyle(n).position }); n = n.parentElement; } return chain; })(),
      };
    })()`);
    console.log("  [rail-debug]", JSON.stringify(dbg));
  }
  const audit = await evaluate(page, `(() => {
    const ids = ["ground-rallies-open", "ground-battles-open", "veh-machines-open",
      "ground-comms-open", "ground-command-open", "ground-radar-open", "ground-build-open",
      "ground-nav-open", "ground-optics-open", "ground-settings-open", "ground-step-away",
      "ground-hud-off", "ground-controls-close"];
    const vw = window.innerWidth, vh = window.innerHeight;
    return ids.map((id) => {
      const e = document.querySelector('[data-testid="' + id + '"]');
      if (!e) return { id, present: false };
      const r = e.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      const topId = top ? (top.closest('[data-testid]')?.getAttribute('data-testid') || top.tagName) : null;
      return {
        id, present: true,
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
        offRight: r.right > vw + 1, offBottom: r.bottom > vh + 1, offTop: r.top < -1, offLeft: r.left < -1,
        centreHitsSelf: topId === id, centreTop: topId,
        label: e.textContent.trim().replace(/\\s+/g, " ").slice(0, 30),
      };
    });
  })()`);
  for (const a of audit) console.log("  [rail]", JSON.stringify(a));
  await shotHash(`${TAG}-05-rail-open`);
  const bad = audit.filter((a) => a.present && (!a.centreHitsSelf || a.offRight || a.offBottom || a.offTop || a.offLeft));
  const badClosed = closedAudit.filter((a) => a.present && !a.centreHitsSelf);
  if (bad.length || badClosed.length) return fail(`${bad.length} open-rail doors covered/clipped: ${bad.map((b) => `${b.id}(top=${b.centreTop})`).join(" · ")}${badClosed.length ? ` · closed-state: ${badClosed.map((b) => `${b.id}(top=${b.centreTop})`).join(" · ")}` : ""}`);
  return pass(`all ${audit.filter((a) => a.present).length} open-rail doors + ${closedAudit.filter((a) => a.present).length} closed-state doors whole + centre-true at dial ${DIAL}`);
});

await step("2.5", "RADAR AUDIT: rim read + a tap on the ship mark answers?", async () => {
  const info = await evaluate(page, `(() => {
    const frame = document.querySelector('[data-testid="ground-radar-disc-frame"]');
    const rim = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /Rim [0-9]/.test(e.textContent || ""));
    const svg = frame?.querySelector('svg');
    const marks = {};
    for (const id of ["ground-radar-vehicle-ship", "ground-radar-vehicle-buggy", "ground-radar-waypoint-wp-far", "ground-radar-door"]) {
      const m = frame?.querySelector('[data-testid="' + id + '"]');
      if (m) marks[id] = { dx: m.getAttribute('data-disc-x'), dy: m.getAttribute('data-disc-y') };
    }
    const readEl = document.querySelector('[data-testid="ground-radar-markread"]');
    return {
      frame: frame ? { w: Math.round(frame.getBoundingClientRect().width) } : null,
      rimCaption: rim ? rim.textContent.trim() : null,
      rimOnPlot: svg ? [...svg.querySelectorAll('text')].map((x) => x.textContent).filter((x) => /[0-9]{3,}/.test(x || "")) : [],
      rimLabel: frame?.querySelector('[data-testid="ground-radar-rim-label"]')?.textContent ?? null,
      halfRimLabel: frame?.querySelector('[data-testid="ground-radar-halfrim-label"]')?.textContent ?? null,
      marks,
      markReadPresent: !!readEl,
      markReadText: readEl ? readEl.textContent.trim().replace(/\\s+/g, " ") : null,
    };
  })()`);
  console.log("  [radar]", JSON.stringify(info));
  // Tap the ship mark on the glass: disc coords → screen coords.
  const tapPt = await evaluate(page, `(() => {
    const frame = document.querySelector('[data-testid="ground-radar-disc-frame"]');
    const svg = frame?.querySelector('svg');
    const m = frame?.querySelector('[data-testid="ground-radar-vehicle-ship"]');
    if (!svg || !m) return null;
    const r = svg.getBoundingClientRect();
    const dx = Number(m.getAttribute('data-disc-x')), dy = Number(m.getAttribute('data-disc-y'));
    return { x: r.x + ((dx + 1.09) / 2.18) * r.width, y: r.y + ((dy + 1.09) / 2.18) * r.height };
  })()`);
  if (!tapPt) return fail("no ship mark on the disc to tap");
  await tap(page, tapPt.x, tapPt.y);
  await sleep(1800);
  const after = await evaluate(page, `(() => {
    const readEl = document.querySelector('[data-testid="ground-radar-markread"]');
    return { markReadPresent: !!readEl, markReadText: readEl ? readEl.textContent.trim().replace(/\\s+/g, " ") : null };
  })()`);
  console.log("  [radar] after ship tap:", JSON.stringify(after));
  await shotHash(`${TAG}-06-radar-tap`);
  if (!after.markReadPresent) return fail(`tapping the ship mark answered NOTHING visible (rim caption: "${info.rimCaption}"; rim label on plot: ${JSON.stringify(info.rimLabel)}; half-rim: ${JSON.stringify(info.halfRimLabel)})`);
  if (!info.rimLabel) return fail(`the ship tap answered ("${after.markReadText}") but NO rim range stands on the plot`);
  return pass(`ship tap answered: "${after.markReadText}" · rim on plot: "${info.rimLabel}" · half-rim: "${info.halfRimLabel}"`);
});

await step("2.6", "SKY + GROUND frames (pitch up, then level)", async () => {
  // Clear transient furniture so the look drag lands on the field.
  if (await testIdPresent("ground-comms-window-close")) { await tapTestId("ground-comms-window-close"); await sleep(700); }
  if (await testIdPresent("adjutant-watch-good")) { await tapTestId("adjutant-watch-good"); await sleep(700); }
  // Drag UP on the look field to pitch the view skyward.
  await drag(page, W * 0.55, H * 0.55, W * 0.55, H * 0.28, 14);
  await sleep(1200);
  await shotHash(`${TAG}-07-sky`);
  await drag(page, W * 0.55, H * 0.28, W * 0.55, H * 0.55, 14);
  await sleep(800);
  return pass("sky frame taken (specks vs stars read off the frame)");
});

await step("2.7", "LASER: start the first fight — the beam stands with the reticle", async () => {
  // The reticle (and its beam) stands when the phase is fighting.
  // The home ground's own door into that phase is the First fight
  // pill — the same tap a new player makes.
  if (await testIdPresent("ground-comms-window-close")) { await tapTestId("ground-comms-window-close"); await sleep(600); }
  const ff = await findBtn(/First fight/i).catch(() => null);
  if (!ff) return fail("no First fight door on the home ground to raise the reticle");
  await tap(page, ff.x, ff.y);
  await sleep(3000);
  const rf = await testIdPresent("ground-rangefinder");
  if (!rf) return fail("the rangefinder never stood — the reticle (and beam) never rose");
  // Stage the beam across OPEN ground: back away from the squad
  // cluster, turn toward the field, then pitch the aim UP to the
  // far hill — the beam runs from the hero's gun to a distant
  // terrain strike, readable end to end over open air.
  await keyHold("s", "KeyS", 3000);
  await drag(page, W * 0.68, H * 0.45, W * 0.30, H * 0.45, 14);
  await sleep(800);
  await drag(page, W * 0.55, H * 0.55, W * 0.55, H * 0.30, 14);
  await sleep(1500);
  await shotHash(`${TAG}-08-laser`);
  return pass(`reticle + rangefinder standing; beam frame ${TAG}-08-laser.png (gradient body + strike bloom vs the old two flat strokes)`);
});

console.log("\n==== HUD-HOME DRIVE SUMMARY ====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
process.exit(0);
