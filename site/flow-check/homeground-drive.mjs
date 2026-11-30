// TARGETED DRIVE — THE CRADLE'S HOME SECTION LAND (owner Nov 3 2026:
// "we better get our terrain, get our section land up at our Cradle…
// build that so we can put our [defenses] up, so we can run around").
// Branch cradle-home-section over TEST tip 070f3d4. DO NOT POUR.
//
// THE JOURNEY, all through the real UI on a fresh account:
//   0.1 sign up → found a Draconian colony → in game.
//   1.1 the Cradle carries the home-ground door.
//   1.2 save truth: the colony record carries its own section — one
//       sector at the true SECTION_SIDE_M, five held plots, controller
//       = the colony itself — and the WAR beachhead list is untouched
//       (the home record never rides it).
//   2.x seam-seed a chaingun pack + Defense Systems 3 (mid-game goods
//       by seed, the exploration-scroll precedent; every behavior under
//       test is still driven through the real UI) → step through the
//       door → the ground renders: SceneHeader (colony name · tier ·
//       live UTC clock), terrain canvas, hero standing at the door.
//   3.x RUN: hold W into the field — the frame moves, and stepping
//       out through ground-exit now GATES (the Ground Door Law: the
//       exit completes only at the door); run back (S) and the pending
//       exit completes on arrival at the door.
//   4.x BUILD: the ground build panel lists the home plots as spots,
//       the ledger reads, Deploy spends the pack (save: fielded record
//       on a home plot, chair "ground"); seam-mature the build clock →
//       reload → the gun stands EMPLACED on the home plot in the save
//       and the panel's standing list names it; a full page reload
//       later it is still there (persistence).
//   5.x TAKE OFF from the standing list → pack back in inventory,
//       emplaced cleared (dismantle = pack back, on home ground).
//   6.x exit at the door → back at the Cradle; war list still clean.
//
// Run: cd site && bun flow-check/homeground-drive.mjs
// Ports are this crew's own (FLOW_PORT 4591 · CDP 9591); only this
// script's own PIDs are killed. Screenshots: flow-check/shots-homeground/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-homeground/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4591);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-homeground";
const W = 800, H = 1280;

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
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, disabled: !!e.disabled }; })()`).catch(() => null);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
// The ground's first mount is heavy (bakes + raycaster spin-up); on a
// contended box the renderer can starve CDP evaluates for tens of
// seconds. Polls therefore treat a failed evaluate as "not yet", never
// as an answer (drives 3–5's lesson — probe aim AND probe patience).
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
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: code === "KeyW" ? 87 : 83 }).catch(() => {});
  await sleep(ms);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: code === "KeyW" ? 87 : 83 }).catch(() => {});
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
// WALK HOME: the gate guidance itself prints the distance to the
// door. Walk W in pulses, read the distance, and turn (ArrowLeft)
// whenever two pulses fail to close it — combat can turn the hero,
// so a blind S-walk can march him deeper (drive-8/9's lesson). The
// pending exit completes by itself inside the door's 3 m.
const walkHome = async (maxCycles = 44) => {
  let lastDist = null;
  let stalls = 0;
  for (let i = 0; i < maxCycles; i++) {
    if (!(await testIdPresent("home-ground-page"))) return true;
    const gateText = await evaluate(page, `document.querySelector('[data-testid="ground-door-gate"]')?.textContent ?? ""`).catch(() => "");
    const m = /([0-9]+(?:\.[0-9]+)?)\s*m/.exec(gateText ?? "");
    const dist = m ? Number(m[1]) : null;
    if (dist !== null && lastDist !== null) {
      if (dist >= lastDist - 0.5) stalls += 1; else stalls = 0;
    }
    if (dist !== null) lastDist = dist;
    if (stalls >= 2) { await keyHold("ArrowLeft", "ArrowLeft", 1100); stalls = 0; lastDist = null; continue; }
    await keyHold("w", "KeyW", 900);
    await sleep(350);
  }
  return !(await testIdPresent("home-ground-page"));
};
// THE DOOR OPENER: the human gesture first (a CDP touch tap at the
// pill's center); if the page does not stand within 25 s — under
// multi-crew box contention the tap can land while the shell is
// still re-standing itself after a reload — fall back to a DOM
// click on the same button (the adjutant drive's own precedent for
// nav tabs: a real activation of the real button through its real
// onClick, never a state poke). The leg reports which hand opened it.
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
const shotHash = async (name) => {
  const path = `${SHOTS}/${name}.png`;
  await screenshot(page, path);
  const buf = await readFile(path);
  return createHash("sha256").update(buf).digest("hex").slice(0, 16);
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
  console.log("[homeground] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[homeground] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[homeground] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[homeground] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- save seam ----------
const ACCOUNT = "HomeCrew" + String(Date.now()).slice(-6);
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
await page.send("Page.navigate", { url: `${BASE}/play` });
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
      const { drag } = await import("./lib.mjs");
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Homeground Cradle");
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

// ---------- Journey 0.5 — settle the colony (the door flow, honestly) ----------
// A fresh founder's shell opens with the GUIDED BATTLE standing — the
// every-open intro that re-stands every load until the act is done
// (adjutant-founding-drive.mjs walks this exact road). Until the
// battle is left and the founding walkthrough completes, the colony
// is NOT settled: judging the home record before this would grade a
// half-open door, not the build (drive-3's lesson — probe aim first).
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
await step("0.5", "settle: leave the guided battle, walk the founding walkthrough", async () => {
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  // The door gate measures "second session" by page loads — reload
  // once, leave the re-stood battle again, re-enter the colony place.
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  // The founding walkthrough fires into the clear air; step it through.
  let walkSeen = false;
  for (let i = 0; i < 16; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) { if (walkSeen) break; await sleep(1500); continue; }
    walkSeen = true;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); } else await sleep(1000);
  }
  const walkGone = !(await testIdPresent("walkthrough-card").catch(() => false));
  // The Adjutant appointment, when it stands, is a real save-writing
  // verb — taking it flushes the server's advance (and with it the
  // home record) to disk before the save-truth leg reads the file.
  let apptTaken = false;
  for (let i = 0; i < 10 && !apptTaken; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    apptTaken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (apptTaken) await sleep(2500);
  }
  return pass(`battle left twice around a reload; walkthrough ${walkSeen ? (walkGone ? "completed" : "stood but would not finish") : "did not fire"}; appointment ${apptTaken ? "taken (save flushed)" : "did not stand"}`);
});

// ---------- Journey 1 — the door + the record ----------
await step("1.1", "the Cradle carries the home-ground door", async () => {
  // Land on the Cradle screen proper (post-founding the player may sit
  // elsewhere; the Cradle nav is the road home).
  const cradleNav = await findBtn("Cradle", true).catch(() => null);
  if (cradleNav) { await tap(page, cradleNav.x, cradleNav.y); await sleep(3500); }
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); return e ? { testid: e.getAttribute('data-testid'), text: e.textContent.trim().slice(0, 60), h: e.getBoundingClientRect().height } : null; })()`);
  if (!door) return fail("no home-ground door on the Cradle (either chair)");
  if (door.h < 44) return fail(`door is ${door.h}px tall — under the 44px touch law`);
  await shotHash("01-cradle-door");
  return pass(`door "${door.text}" via ${door.testid}, ${Math.round(door.h)}px tall`);
});
let warCount0 = null;
await step("1.2", "save truth: the home section record, war list untouched", async () => {
  const saves = await readSave();
  const st = activeState(saves);
  const hg = st.homeGround;
  if (!hg) return fail(`no homeGround record on the colony save after founding + advance (war list holds ${(st.beachheads ?? []).length} — if that is seeded too, the advance persisted and home seeding is broken; if both are empty, no mutation has flushed the advance yet)`);
  if (hg.id !== "bh-home") return fail(`home record id ${hg.id}`);
  // The war model stores NO sideM on a sector — a sector's size is the
  // surveyor's constant (site-sections SECTION_SIDE_M), so the record's
  // section truth is its SHAPE: exactly one sector holding the plots.
  // (The constant tie itself is pinned in home-ground.test.ts.)
  const sector = (hg.sectors ?? [])[0];
  if ((hg.sectors ?? []).length !== 1 || !sector)
    return fail(`sectors: ${(hg.sectors ?? []).length} — not one single section`);
  if ((hg.bunkers ?? []).length !== 5) return fail(`${(hg.bunkers ?? []).length} home plots, want 5`);
  const sectorPlots = [...(sector.bunkerIds ?? [])].sort();
  const recordPlots = (hg.bunkers ?? []).map((b) => b.id).sort();
  if (JSON.stringify(sectorPlots) !== JSON.stringify(recordPlots))
    return fail(`sector bunkerIds ${JSON.stringify(sectorPlots)} do not match the record's plots ${JSON.stringify(recordPlots)}`);
  const stray = hg.bunkers.find((b) => b.controller?.colonyId !== st.gameId);
  if (stray) return fail(`home plot ${stray.id} held by ${stray.controller?.colonyId}, not the colony`);
  warCount0 = (st.beachheads ?? []).length;
  if ((st.beachheads ?? []).some((b) => b.id === "bh-home")) return fail("the home record leaked into the WAR list");
  return pass(`bh-home: one single section, its 5 plots all held by the colony; war list carries ${warCount0} fronts, none of them home`);
});

// ---------- Journey 2 — seed the kit, step out the door ----------
await step("2.1", "seam-seed: a chaingun pack + Defense Systems 3 + supplies", async () => {
  await seedSave((st) => {
    st.defenseSystemsLevel = 3;
    st.turretPacks = { packs: { chaingun: 1 }, building: [], fielded: [] };
    st.resources = { ...(st.resources ?? {}), supplies: 5000 };
  });
  const saves = await readSave();
  const st = activeState(saves);
  if (st.turretPacks?.packs?.chaingun !== 1) return fail("pack seed did not land");
  // The seam reload re-stands the guided battle, and a STANDING
  // guided battle yanks the player in at its next touchdown (drive-8's
  // lesson: entered the ground clean, yanked into the battle 2 s
  // later). Leave it again and re-enter the colony place before the
  // ground legs — a left battle does not yank.
  await leaveStandingBattle();
  await enterColonyTab();
  return pass("seeded on the seam; the re-stood battle left again before the ground legs");
});
await step("2.2", "through the door: ground renders with its SceneHeader", async () => {
  const opened = await openHomeGround();
  if (!opened.ok) return fail(`home ground page never opened (method: ${opened.method})`);
  await sleep(6000); // let the ground scene stand up + first frames render
  const head = await evaluate(page, `(() => {
    const page = document.querySelector('[data-testid="home-ground-page"]');
    const header = page?.querySelector('header');
    return {
      headerText: (header?.innerText || "").replace(/\\s+/g, " ").slice(0, 200),
      ground: !!document.querySelector('[data-testid="ground-view"]'),
      canvas: (() => { const c = document.querySelector('[data-testid="ground-view"] canvas'); return c ? { w: c.width, h: c.height } : null; })(),
    };
  })()`);
  if (!head.ground || !head.canvas) return fail("ground view / canvas never mounted");
  if (!/Homeground Cradle|Commander/.test(head.headerText)) return fail(`header does not carry the colony identity: "${head.headerText}"`);
  if (!/T\d/.test(head.headerText)) return fail(`header carries no tier: "${head.headerText}"`);
  if (!/\d{2}:\d{2}:\d{2}/.test(head.headerText)) return fail(`header carries no live clock: "${head.headerText}"`);
  if (!/Home Ground/.test(head.headerText)) return fail(`header sub does not name the ground: "${head.headerText}"`);
  await shotHash("02-ground-arrival");
  return pass(`opened by ${opened.method} · header: "${head.headerText}" · canvas ${head.canvas.w}×${head.canvas.h}`);
});

// ---------- Journey 3 — run the ground (the door law proves the run) ----------
await step("3.1", "run into the field: the exit gates until you walk back to the door", async () => {
  const before = await shotHash("03a-at-door");
  // A SHORT run out and a fast return: the staged Chorus squad stands
  // ~62 m off and closes while you dally — long excursions end in a
  // firefight that scrambles any blind walk home (drives 8/9/10).
  // Out ~8-10 m (past the door's 3 m, well short of contact), prove
  // the gate, and come straight back while the hero's facing is his
  // own: S is +z, the door's road.
  await keyHold("w", "KeyW", 1300);
  await sleep(300);
  const after = await shotHash("03b-in-field");
  if (before === after) return fail("frame identical after the forward run — the hero did not move");
  const exitBtn = await tapTestId("ground-exit");
  if (!exitBtn) return fail("no ground-exit control");
  let gated = false;
  for (let i = 0; i < 6 && !gated; i++) { gated = await testIdPresent("ground-door-gate"); if (!gated) await sleep(1000); }
  const stillHere = await testIdPresent("home-ground-page");
  if (!stillHere) return fail("exit completed from mid-field — the Ground Door Law is broken here");
  // Straight back in one held S, then pulse until the pending exit
  // completes at the door; the steering walk is the last resort.
  let closed = false;
  await keyHold("s", "KeyS", 2600);
  for (let i = 0; i < 8 && !closed; i++) {
    closed = !(await testIdPresent("home-ground-page"));
    if (!closed) { await keyHold("s", "KeyS", 800); await sleep(300); }
  }
  if (!closed) closed = await walkHome(24);
  if (!closed) return fail("came straight back and steered by the gate for ~60s more, and the pending exit never completed");
  if (!gated) return fail("the exit held mid-field (the law held) but the door-gate guidance never showed within 15s");
  const back = await testIdPresent("cradle-home-ground-door").catch(() => false);
  const backFb = await testIdPresent("cradle-home-ground-door-fallback").catch(() => false);
  if (!back && !backFb) return fail("exit completed but we did not land back at the Cradle");
  return pass("frame moved under the run; exit gated mid-field with guidance; walking back to the door completed the exit onto the Cradle");
});

// ---------- Journey 4 — put a gun on the home land ----------
await step("4.1", "deploy a pack on a home plot through the ground build panel", async () => {
  const opened = await openHomeGround();
  if (!opened.ok) return fail(`home ground did not re-open (method: ${opened.method})`);
  await sleep(5000);
  const openBtn = await tapTestId("ground-build-open");
  if (!openBtn) return fail("no build (🔨) chair on the home ground rail");
  let panelUp = false;
  for (let i = 0; i < 12 && !panelUp; i++) {
    panelUp = await testIdPresent("ground-build-window");
    if (!panelUp) { if (i === 5) await tapTestId("ground-build-open").catch(() => {}); await sleep(1500); }
  }
  if (!panelUp) return fail("build chair tapped but the build panel never stood within 18s");
  const panel = await evaluate(page, `(() => {
    const p = document.querySelector('[data-testid="ground-build-window"]');
    if (!p) return null;
    const spots = [...p.querySelectorAll('[data-testid^="ground-build-spot-"]')].map((b) => b.getAttribute('data-testid'));
    const deploy = p.querySelector('[data-testid="ground-build-deploy"]');
    const ledger = p.querySelector('[data-testid="ground-build-ledger"]');
    const gate = p.querySelector('[data-testid="ground-build-gate"]');
    return { spots, deployDisabled: deploy ? !!deploy.disabled : null, ledger: ledger ? ledger.innerText.replace(/\\s+/g, " ").slice(0, 200) : null, gate: gate ? gate.innerText.slice(0, 120) : null };
  })()`);
  if (!panel) return fail("build panel never opened");
  if (!panel.spots.length || !panel.spots.every((s) => s.includes("bk-bh-home-")))
    return fail(`build spots are not the home plots: ${JSON.stringify(panel.spots)}`);
  if (!panel.ledger) return fail("no NEED/HAVE ledger on the build panel");
  if (panel.deployDisabled) return fail(`deploy button disabled — gate: ${panel.gate ?? "(none shown)"} · ledger: ${panel.ledger}`);
  const deployBtn = await tapTestId("ground-build-deploy");
  if (!deployBtn || deployBtn.disabled) return fail("deploy tap missed");
  await sleep(3500);
  const saves = await readSave();
  const st = activeState(saves);
  const f = (st.turretPacks?.fielded ?? [])[0];
  if (!f) return fail("no fielded record in the save after deploy");
  if (!String(f.spotId).startsWith("bk-bh-home-")) return fail(`fielded on ${f.spotId}, not a home plot`);
  if (f.chair !== "ground") return fail(`fielded chair ${f.chair}, want "ground"`);
  if ((st.turretPacks?.packs?.chaingun ?? 0) !== 0) return fail("the pack was not spent");
  await shotHash("04-building");
  return pass(`fielded ${f.kind} on ${f.spotId} (chair ground, status ${f.status}); pack spent; ledger read: "${panel.ledger}"`);
});
await step("4.2", "mature + reload: the gun stands emplaced on the home plot", async () => {
  await seedSave((st) => {
    for (const f of st.turretPacks?.fielded ?? []) f.readyAt = Date.now() - 1000;
  });
  // The seam reload re-stands the guided battle — leave it again (a
  // standing battle yanks at touchdown; a left one does not).
  await leaveStandingBattle();
  await enterColonyTab();
  // Re-enter the ground after the seam reload.
  let ok = false;
  for (let i = 0; i < 20 && !ok; i++) { ok = await testIdPresent("cradle-home-ground-door") || await testIdPresent("cradle-home-ground-door-fallback"); if (!ok) await sleep(1000); }
  const opened = await openHomeGround();
  if (!opened.ok) return fail(`home ground did not re-open after maturity (method: ${opened.method})`);
  await sleep(5000);
  // The pack machine's truth: fielded turrets live in
  // turretPacks.fielded (never in bunker.emplaced — that array is
  // static kit) and stand live by wall clock. Assert the record and
  // prove it where the player sees it: the standing list.
  const saves = await readSave();
  const st = activeState(saves);
  const rec = (st.turretPacks?.fielded ?? []).find((f) => f.kind === "chaingun" && (st.homeGround?.bunkers ?? []).some((bk) => bk.id === f.spotId));
  if (!rec) return fail("no fielded chaingun record on a home plot after maturity + reload");
  const openBtn = await tapTestId("ground-build-open");
  if (!openBtn) return fail("build chair gone");
  let panelUp = false;
  for (let i = 0; i < 12 && !panelUp; i++) { panelUp = await testIdPresent("ground-build-window"); if (!panelUp) { if (i === 5) await tapTestId("ground-build-open").catch(() => {}); await sleep(1500); } }
  if (!panelUp) return fail("build panel never stood for the standing-gun proof");
  const standing = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="ground-build-takeoff-"]')].map((b) => b.getAttribute('data-testid')))()`);
  if (!standing.length) return fail("the standing-guns list does not name the fielded gun");
  await shotHash("05-turret-standing");
  return pass(`fielded chaingun stands on ${rec.spotId} (record ${rec.id}); standing list offers ${standing[0]}`);
});

// ---------- Journey 5 — take it off: pack back ----------
await step("5.1", "dismantle from the ground: pack returns whole", async () => {
  const saves0 = await readSave();
  const f = (activeState(saves0).turretPacks?.fielded ?? [])[0];
  if (!f) return fail("no fielded record to dismantle");
  let btn = await tapTestId(`ground-build-takeoff-${f.id}`);
  if (!btn) {
    // The standing list lives in the build panel — stand it up (a
    // prior leg may have closed it) and tap from there.
    const openBtn = await tapTestId("ground-build-open");
    if (!openBtn) return fail("build chair gone for the dismantle");
    let panelUp = false;
    for (let i = 0; i < 12 && !panelUp; i++) { panelUp = await testIdPresent("ground-build-window"); if (!panelUp) { if (i === 5) await tapTestId("ground-build-open").catch(() => {}); await sleep(1500); } }
    if (!panelUp) return fail("build panel never stood for the dismantle");
    btn = await tapTestId(`ground-build-takeoff-${f.id}`);
  }
  if (!btn) return fail("no Take off button for the standing gun");
  await sleep(3500);
  const saves = await readSave();
  const st = activeState(saves);
  if ((st.turretPacks?.fielded ?? []).length !== 0) return fail("fielded record survived the dismantle");
  if ((st.turretPacks?.packs?.chaingun ?? 0) !== 1) return fail("the pack did not come back");
  const plot = (st.homeGround?.bunkers ?? []).find((b) => b.id === f.spotId);
  if ((plot?.emplaced ?? []).length !== 0) return fail("the plot still carries the gun");
  return pass(`Take off on ${f.spotId}: fielded cleared, chaingun pack back in inventory, plot bare`);
});

// ---------- Journey 6 — leave by the door; the war list never knew ----------
await step("6.1", "exit at the door → Cradle; war list still clean", async () => {
  // Close the build panel (its own close control), then step out.
  await evaluate(page, `(() => { const p = document.querySelector('[data-testid="ground-build-window"]'); const b = p && [...p.querySelectorAll('button')].find((x) => /✕|×|Close/i.test(x.textContent || "") || /close/i.test(x.getAttribute('aria-label') || "")); if (b) b.click(); })()`);
  await sleep(800);
  const exitBtn = await tapTestId("ground-exit");
  if (!exitBtn) return fail("no ground-exit control for the final exit");
  let closed = false;
  for (let i = 0; i < 15 && !closed; i++) { closed = !(await testIdPresent("home-ground-page")); if (!closed) await sleep(1000); }
  if (!closed) {
    // Gated — the hero is not at the door. Walk home by the gate's
    // own distance, the same road as leg 3.1.
    closed = await walkHome();
  }
  if (!closed) return fail("the final exit never completed, even after walking back to the door");
  const back = (await testIdPresent("cradle-home-ground-door")) || (await testIdPresent("cradle-home-ground-door-fallback"));
  if (!back) return fail("not back at the Cradle after the exit");
  const saves = await readSave();
  const st = activeState(saves);
  if ((st.beachheads ?? []).length !== warCount0) return fail(`war list changed: ${warCount0} → ${(st.beachheads ?? []).length}`);
  if ((st.beachheads ?? []).some((b) => b.id === "bh-home")) return fail("home record leaked into the war list by the end");
  if (!st.homeGround) return fail("the home record vanished");
  return pass(`back at the Cradle; war list still ${warCount0} fronts; home record persists on the save`);
});

console.log("\n===== HOME GROUND DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
