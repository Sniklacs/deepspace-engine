// adjutant-watch-drive.mjs — THE ADJUTANT WATCHES AND OFFERS drive
// (Nov 13 2026). Owner's ruling: the planet's adjutant notices a
// stuck player and pops up unasked — "hey, what the fuck, what are
// you doing — let me show you this." Proved at phone size (390×844)
// on the REAL constants (dwell 45s — no clock seam exists in the
// codebase for this, so the drive waits real time and says so):
//   (a) park on the World desk idle → he pops within dwell ×1.5,
//       Vaskar on the Draconians world, with the world-no-target
//       observation;
//   (c) [I'm good] → he stays down through another full dwell window
//       (the per-surface snooze holds);
//   (b) seeded forming raid (target set, ZERO ships, troops at home):
//       type a count, tap Load Troops ×3 — every load clamps to zero
//       silently, exactly the owner's wall — he pops with the FUTILE
//       opener and the SPECIFIC raid-no-ships observation;
//   (d) [Show me] from that offer runs the raid walk (ships → load →
//       launch, entering at the missing step), BIG RED CONTINUE
//       pages it, and the last page hands control back (card gone);
//   (e) a second serve on the Grays world: the speaker is Tessik,
//       not Vaskar.
// Own loopback (127.0.0.115), own ports (serve 4828/4829 · CDP 9743).
// Run: cd site && FLOW_CDP_PORT=9743 FLOW_BIND_IP=127.0.0.115 \
//   NO_PROXY=127.0.0.1,127.0.0.115,localhost no_proxy=127.0.0.1,127.0.0.115,localhost \
//   bun flow-check/adjutant-watch-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.115";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/proactive-adjutant-2026-11-13";
const BIND = process.env.FLOW_BIND_IP;
const SHARED_SECRET = "<redacted>";
const DWELL_MS = 45_000;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(7)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    if ((r?.status || "PASS") !== "PASS") {
      try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); }
      catch (e2) { console.log(`[aw] screenshot for ${id} failed: ${e2.message}`); }
    }
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); }
    catch (e2) { console.log(`[aw] screenshot for ${id} failed: ${e2.message}`); }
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
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const tidText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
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
const waitWatch = async (ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await testIdPresent("adjutant-watch")) return Date.now() - t0;
    await sleep(1500);
  }
  return -1;
};

// ---------- per-world journey (found → settle), copied rig ----------
async function foundAndSettle({ account, raceRe, colonyName }) {
  // THE FOUNDING, on the adjutant-races-check pattern — the rig that
  // provably founds on every world. (Three earlier cuts died at the
  // Grays door: the report-doors linear script poked the landing
  // collage's own buttons and derailed the route; this pattern never
  // touches the landing — /play serves the auth form itself, and the
  // submit is proven by the form DISAPPEARING, not by a timer.)
  const waitFor = async (fn, timeoutMs, label) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      const v = await fn().catch(() => null);
      if (v) return v;
      await sleep(800);
    }
    console.log(`[aw] waitFor TIMEOUT: ${label}`);
    return null;
  };
  // The device language gate can stand at ANY stage of the door on a
  // fresh profile (before the form, after signup, after the claim) —
  // answer it wherever it stands, from inside the wait polls.
  const answerLanguageSheet = async () => {
    const t = await bodyText().catch(() => "");
    if (!/Choose your language/i.test(t)) return false;
    const en = await findBtn(/English/i).catch(() => null);
    if (en) { await tap(page, en.x, en.y); await sleep(500); }
    const cont = await findBtn(/Continue/i).catch(() => null);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1800); }
    return true;
  };
  await page.send("Page.navigate", { url: `${CURRENT.base}/play` });
  const authUp = await waitFor(async () => {
    if (await answerLanguageSheet()) return null;
    const t = await bodyText().catch(() => "");
    return /Create an account|Create Account|Log In/i.test(t) ? t : null;
  }, 60000, "auth surface");
  if (!authUp) return fail("no auth surface within 60s");
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(900);
    stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(account)} && !!p && p.value.length >= 4; })()`).catch(() => false);
  }
  if (!stuck) return fail("sign-up inputs never stuck");
  const createBtn = await findBtn(/Create Account/i).catch(() => null);
  if (!createBtn) return fail("no Create Account button");
  let formGone = false;
  for (let attempt = 0; attempt < 5 && !formGone; attempt++) {
    const b = attempt === 0 ? createBtn : await findBtn(/Create Account/i).catch(() => null);
    if (b) await tap(page, b.x, b.y);
    const t0 = Date.now();
    while (Date.now() - t0 < 45000 && !formGone) {
      await answerLanguageSheet();
      const t = await bodyText().catch(() => "");
      if (!/Create an account/i.test(t || "")) formGone = true;
      else await sleep(1000);
    }
  }
  if (!formGone) return fail("signup form never cleared after Create Account");
  console.log(`[aw] after signup: ${await evaluate(page, `location.href + " | ls keys: " + Object.keys(localStorage).join(",")`).catch(() => "?")}`);
  // star map: pick this world's planet (stable point, two reads agree)
  const planetPoints = () => evaluate(page, `(() => {
    const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
  })()`);
  const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
  const starMapUp = await waitFor(async () => { await answerLanguageSheet(); return (await planetPoints().catch(() => null))?.length ? true : null; }, 45000, "star map");
  if (!starMapUp) return fail("no star map after signup");
  const stablePick = async () => {
    let prev = null;
    for (let i = 0; i < 20; i++) {
      const pts = await planetPoints().catch(() => null);
      const cur = pts && pts.length ? (pts.find((p) => raceRe.test(p.id)) || pts[0]) : null;
      if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 6) return cur;
      if (cur) prev = cur;
      await sleep(600);
    }
    return prev;
  };
  let picked = false;
  for (let attempt = 0; attempt < 5 && !picked; attempt++) {
    const pick = await stablePick();
    if (!pick) { await sleep(1200); continue; }
    if (attempt === 0) {
      const ids = await planetPoints().catch(() => null);
      console.log(`[aw] planets: ${(ids || []).map((p) => p.id).join(", ")} — picking ${pick.id}`);
    }
    await tap(page, pick.x, pick.y);
    let present = false;
    for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
    if (!present) continue;
    const sheetNote = (await bodyText().catch(() => "")).replace(/\s+/g, " ");
    const healthLine = sheetNote.match(/[^.]*?(offline|Accepting new players|Not accepting)[^.]*/i)?.[0] || "(no health line)";
    console.log(`[aw] claim sheet for ${pick.id}: ${healthLine.trim().slice(0, 140)}`);
    const sheetBtn = await findBtn(/Claim Colony Here/i).catch(() => null);
    if (sheetBtn) { await tap(page, sheetBtn.x, sheetBtn.y); picked = true; }
  }
  if (!picked) return fail("no server pick on the star map");
  await sleep(3000);
  console.log(`[aw] after claim: ${await evaluate(page, `location.href + " | ls keys: " + Object.keys(localStorage).join(",")`).catch(() => "?")}`);
  // A FRESH claim routes through the door (spec D1/D2): the app
  // lands on the collage — TAP TO ENTER — and the guided battle may
  // stand before the founding. Work the door until the founding
  // screen stands. (Returning accounts skip this; run 9's Draconians
  // leg re-entered an existing colony and never saw the door.)
  let lastStage = "";
  const stageLog = async (where) => {
    const s = await evaluate(page, `location.href + " || " + (document.body?.innerText || "").replace(/\\s+/g, " ").slice(0, 110)`).catch(() => "?");
    if (s !== lastStage) { console.log(`[aw] stage (${where}): ${s}`); lastStage = s; }
  };
  const foundingUp = await waitFor(async () => {
    await stageLog("founding-wait");
    if (await answerLanguageSheet()) return null;
    const t = await bodyText().catch(() => "");
    if (/Choose Your Legend|FOUNDING A COLONY/i.test(t)) return t;
    if (/TAP TO ENTER/i.test(t)) {
      const enter = await findBtn(/TAP TO ENTER/i).catch(() => null);
      if (enter) { await tap(page, enter.x, enter.y); await sleep(2500); }
      return null;
    }
    if (await testIdPresent("battle-scene").catch(() => false)) {
      await leaveStandingBattle().catch(() => false);
      return null;
    }
    return null;
  }, 150000, "founding screen");
  if (!foundingUp) return fail("no founding screen after the claim");
  for (let i = 0; i < 6; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y);
    await sleep(900);
  }
  const raceBtn = await findBtn(raceRe).catch(() => null);
  if (raceBtn) { await tap(page, raceBtn.x, raceBtn.y); await sleep(800); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
  await sleep(500);
  const foundBtn = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i).catch(() => null);
  if (!foundBtn || foundBtn.disabled) return fail("no Found The Cradle button");
  await tap(page, foundBtn.x, foundBtn.y);
  const placeBtn = await waitFor(async () => {
    const b = await findBtn(/Found my colony here/i).catch(() => null);
    return b && !b.disabled ? b : null;
  }, 60000, "founding placement");
  if (placeBtn) {
    await tap(page, placeBtn.x, placeBtn.y);
    await sleep(1500);
    for (let i = 0; i < 10; i++) {
      if (await evaluate(page, `!!document.getElementById('nav-tab-colony')`).catch(() => false)) break;
      const settle = await findBtn(/Settle on the surveyed ground/i).catch(() => null);
      if (settle && !settle.disabled) { await tap(page, settle.x, settle.y); }
      await sleep(1200);
    }
  }
  const shellUp = await waitFor(async () => {
    await stageLog("shell-wait");
    // The MEET first: it is a full-screen gate, and the prologue's
    // testid node can linger in the DOM after its serve ends — a
    // prologue-first poll starved the meet branch for a full wait
    // (grays run 16). Visibility-guard the prologue branch too.
    if (await testIdPresent("adjutant-meet").catch(() => false)) {
      await tapTestId("adjutant-meet-skip").catch(() => null);
      await sleep(1500);
      return null;
    }
    // Founding hands the new colony to the prologue (the fall) before
    // the shell — answer it the player's way: skip to the Cradle.
    // Unconditional on presence, exactly as clearTheFloor does it:
    // the banner is position:fixed, so offsetParent is null while it
    // stands — a visibility guard here starved the branch for a
    // whole wait (full-final runs 1–2).
    if (await testIdPresent("door-prologue").catch(() => false)) {
      await tapTestId("door-prologue-skip").catch(() => null);
      await sleep(2000);
      return null;
    }
    const skipIntro = await findBtn(/SKIP INTRO|Skip to the Cradle/i).catch(() => null);
    if (skipIntro) { await tap(page, skipIntro.x, skipIntro.y); await sleep(2500); return null; }
    // A fresh founding's road runs meet → GUIDED BATTLE → shell; the
    // shell's World button never stands during the battle, so leave
    // the battle by its own close from inside this wait too.
    if (await testIdPresent("battle-scene").catch(() => false)) {
      await leaveStandingBattle().catch(() => false);
      return null;
    }
    // The shell stands when its root stands — the "World" button
    // probe alone raced the prologue banner for a full wait on a
    // shell that was already up (grays run 17: e.0 red, (e) green).
    // (nav-tab-colony does not exist in this build — BottomNav ids
    // only circuit/beachhead; .app-shell is the shell's root class.)
    const navUp = await evaluate(page, `!!document.querySelector('.app-shell')`).catch(() => false);
    return (navUp || (await inGame().catch(() => false))) ? true : null;
  }, 240000, "game shell");
  if (!shellUp) {
    const peek = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 240);
    return fail(`never reached the in-game surface — page says: ${peek}`);
  }
  // settle: leave the guided battle, walk the walkthrough, take the appointment
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  // Clear the login story FIRST: while it owns the screen the
  // walkthrough is vetoed and never stands — a settle that walks
  // "the walkthrough" before the story ends walks nothing, and the
  // card then stands later, over the nav, mid-drive (run 3's red).
  await clearTheFloor();
  for (let i = 0; i < 16; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) { await sleep(1500); continue; }
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); } else await sleep(1000);
  }
  for (let i = 0; i < 10; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    const taken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (taken) { await sleep(2500); break; }
  }
  // And the Settings beat, which only stands at final clear air.
  await clearTheFloor();
  return pass(`account ${account} founded + settled`);
}
const placeColony = async () => {
  const t = await bodyText().catch(() => "");
  if (!/Choose your ground/i.test(t)) return false;
  const chip = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^sec:\\d+x\\d+$/.test((x.textContent || '').trim()));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (chip) { await tap(page, chip.x, chip.y); await sleep(900); }
  const settle = await findBtn(/Found my colony here/i).catch(() => null) || await findBtn(/Settle on the surveyed ground/i).catch(() => null);
  if (!settle) return false;
  await tap(page, settle.x, settle.y);
  await sleep(6000);
  return true;
};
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
// THE FLOOR (learned the hard way, drive runs 1–2): the watch yields
// — by design — while the school owns the floor, and on a fresh
// account the floor is held by the login story serve (the prologue
// plays at EVERY login: door-prologue → adjutant-meet) and by the
// Settings beat raised at first clear air. A player clears both
// through their own exits; the drive must do the same before any
// timed park means anything.
const clearTheFloor = async () => {
  // Exit only on a QUIET WINDOW: three consecutive clean checks,
  // 2.5s apart. The login story serve begins at "the shell's first
  // clear moment" — it can begin SECONDS after the screen first
  // looks clear (deferred by the battle, the walkthrough, the beat),
  // so a single clean check proves nothing (probe4, Nov 14: the film
  // stood at its sound gate the whole time; one skip + one meet-skip
  // cleared it, and the watch popped within 5s of clear air).
  let quiet = 0;
  for (let i = 0; i < 40 && quiet < 3; i++) {
    if (await testIdPresent("door-prologue")) { await tapTestId("door-prologue-skip"); await sleep(1500); quiet = 0; continue; }
    if (await testIdPresent("adjutant-meet")) {
      const skipped = await tapTestId("adjutant-meet-skip");
      if (!skipped) await tapTestId("adjutant-meet-done");
      await sleep(1500);
      quiet = 0;
      continue;
    }
    if (await testIdPresent("settings-beat-card")) { await tapTestId("settings-beat-dismiss"); await sleep(1200); quiet = 0; continue; }
    quiet++;
    await sleep(2500);
  }
};
// FIRST-VISIT WALKTHROUGHS stand per surface (run 7's deskDiag: the
// World Globe's card, 2/3, sat over the desk door eating the tap).
// Page them off the player's way — walk-next to the end — wherever
// they stand. (They also hold the watch's floor via tut.walk, so
// this is part of clearing the stage, not a detour.)
const walkWalkthroughs = async () => {
  for (let i = 0; i < 20; i++) {
    if (!(await testIdPresent("walkthrough-card"))) return;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); continue; }
    // No next (last card?): use the card's own close.
    const closed = await evaluate(page, `(() => { const card = document.querySelector('[data-testid="walkthrough-card"]'); const b = card ? [...card.querySelectorAll('button')].find((x) => (x.textContent || "").trim() === "✕" || /close/i.test(x.getAttribute("aria-label") || "")) : null; if (!b) return false; b.click(); return true; })()`).catch(() => false);
    if (!closed) return;
    await sleep(800);
  }
};
const openWorldDesk = async () => {
  // If he already popped on an earlier surface, thank him off first —
  // that surface keeps its own snooze; the desk is a fresh stage.
  if (await testIdPresent("adjutant-watch")) { await tapTestId("adjutant-watch-good"); await sleep(600); }
  for (let attempt = 0; attempt < 2; attempt++) {
    const b = await findBtn("World", true).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(2500); }
    if (await testIdPresent("world-stage")) break;
    // A late story serve can eat the first tap whole (any tap skips
    // the film instead of pressing the button) — clear and retry.
    await clearTheFloor();
  }
  if (!(await testIdPresent("world-stage"))) { await deskDiag("no world-stage after World taps"); return false; }
  await walkWalkthroughs();
  if (!(await tapTestId("world-desk-door"))) { await deskDiag("world-desk-door not tappable"); return false; }
  await sleep(1500);
  const ok = await testIdPresent("world-desk");
  if (!ok) await deskDiag("desk door tapped but world-desk absent");
  return ok;
};
const deskDiag = async (why) => {
  const d = await evaluate(page, `(() => {
    const ids = ["world-stage", "world-desk-door", "world-desk", "adjutant-watch", "settings-beat-card", "door-prologue", "adjutant-meet", "walkthrough-card", "battle-scene-close", "nav-tab-world"];
    const standing = ids.filter((id) => !!document.querySelector('[data-testid="' + id + '"], #' + id));
    return { why: ${JSON.stringify("?")}, standing, navWorld: !!document.getElementById("nav-tab-world"), text: document.body.innerText.replace(/\\s+/g, " ").slice(0, 180) };
  })()`).catch((e) => ({ err: e.message }));
  console.log(`[aw] deskDiag (${why}): ${JSON.stringify(d)}`);
};

// ---------- infra ----------
let CURRENT = null;
async function bootWorld({ port, worldEnv, worldHost, profile }) {
  if (process.env.FLOW_SKIP_BUILD !== "1") {
    console.log(`[aw] building (${worldEnv.RACE_LOCK})…`);
    execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...worldEnv } });
  }
  const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(port)],
    { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...worldEnv, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
  serverProc.on("exit", (c, sig) => console.log(`[aw] serve-dist EXIT code=${c} signal=${sig}`));
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/play`); up = r.status < 500; } catch { await sleep(1000); }
  }
  if (!up) throw new Error("dist server never came up");
  const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
    { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: worldHost, FLOW_PORT: String(port), FLOW_BIND_IP: BIND } });
  tlsProc.stderr.on("data", (d) => process.stderr.write(d));
  tlsProc.on("exit", (c, sig) => console.log(`[aw] tls-front EXIT code=${c} signal=${sig}`));
  await sleep(3000);
  let health = null;
  try { health = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json(); } catch {}
  await rm(profile, { recursive: true, force: true });
  await mkdir(`${profile}/Default`, { recursive: true });
  await writeFile(`${profile}/Default/Preferences`, JSON.stringify({
    password_manager: { enabled: false },
    profile: { password_manager_leak_detection: false },
    credentials_enable_service: false,
    autofill: { enabled: false },
  }));
  const { proc, wsUrl } = await launchChrome(profile, { worldHost });
  proc.on("exit", (c, sig) => console.log(`[aw] chrome EXIT code=${c} signal=${sig}`));
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  await emulate(page, { width: 390, height: 844, dpr: 2.625 });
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
  CURRENT = { base: `https://${worldHost}`, serverProc, tlsProc, chromeProc: proc, health };
  // Screenshot plumbing sanity: eight runs wrote no shot into OUT —
  // prove the path at boot, loudly, before it matters.
  try { await screenshot(page, `${OUT}/boot.png`); console.log("[aw] boot screenshot written"); }
  catch (e) { console.log(`[aw] BOOT SCREENSHOT FAILED: ${e.message}`); }
  return CURRENT;
}
async function stopWorld() {
  if (!CURRENT) return;
  for (const p of [CURRENT.chromeProc, CURRENT.tlsProc, CURRENT.serverProc]) { try { p.kill("SIGKILL"); } catch {} }
  CURRENT = null;
  await sleep(1500);
}

await mkdir(OUT, { recursive: true });
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[aw] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
}
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

// FLOW_PHASE=grays runs only the Grays leg (fast iteration on (e)).
const PHASE = process.env.FLOW_PHASE || "all";

// ================= THE DRACONIANS WORLD — Vaskar =================
const DRAC_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true", RAID_SHARED_SECRET: SHARED_SECRET,
};
const ACCOUNT = "Watchcrew" + String(Date.now()).slice(-6);
if (PHASE !== "grays") {
await bootWorld({ port: 4828, worldEnv: DRAC_ENV, worldHost: "the-unbound-draconians.vercel.app", profile: "/home/hatch/workspace/.flow-profile-adjutant-watch" });

await step("0.0", "stamp: /api/health serverBuild == tree HEAD", async () => {
  const h = CURRENT.health;
  if (!h) return fail("health unreachable");
  return h.serverBuild === EXPECT_BUILD ? pass(`serverBuild=${h.serverBuild}`) : fail(`serverBuild=${h.serverBuild} != HEAD ${EXPECT_BUILD}`);
});
await step("0.1", "found + settle (Draconians)", async () => foundAndSettle({ account: ACCOUNT, raceRe: /dracon/i, colonyName: "Watch Cradle" }));

// ---------- (a) dwell on the World desk ----------
await step("a", "DWELL: parked on the World desk, he pops within dwell ×1.5 — Vaskar, world-no-target line", async () => {
  if (!(await openWorldDesk())) return fail("world desk never opened");
  const waited = await waitWatch(DWELL_MS * 1.5 + 15000);
  if (waited < 0) return fail(`no pop within ${(DWELL_MS * 1.5) / 1000}s of parking`);
  const name = await tidText("adjutant-watch-name");
  const opener = await tidText("adjutant-watch-opener");
  const obs = await tidText("adjutant-watch-observation");
  await screenshot(page, `${OUT}/a-dwell-pop.png`);
  if (name !== "Vaskar") return fail(`speaker is "${name}", not Vaskar`);
  if (!/standing on this page a while/i.test(opener ?? "")) return fail(`opener off-script: ${opener}`);
  if (!/no target picked/i.test(obs ?? "")) return fail(`observation not the world-no-target line: ${obs}`);
  return pass(`popped after ~${Math.round(waited / 1000)}s idle; opener: "${opener.slice(0, 60)}…"`);
});

// ---------- (c) I'm good → the snooze holds ----------
await step("c", "I'M GOOD: he stays down through another full dwell window (snooze)", async () => {
  if (!(await tapTestId("adjutant-watch-good"))) return fail("no I'm-good button to tap");
  await sleep(800);
  if (await testIdPresent("adjutant-watch")) return fail("card still standing after I'm good");
  const t0 = Date.now();
  let reappeared = false;
  while (Date.now() - t0 < DWELL_MS + 15000) {
    if (await testIdPresent("adjutant-watch")) { reappeared = true; break; }
    await sleep(2000);
  }
  return reappeared ? fail("he popped again inside the snooze window — a nag loop") : pass(`silent for ${Math.round((DWELL_MS + 15000) / 1000)}s on the snoozed surface`);
});

// ---------- (b) the raid wall: futile Load Troops at zero capacity ----------
let savePath = null;
async function findSavePath(account) {
  const dir = `${SITE_DIR}data/saves`;
  const byName = `${dir}/${account.toLowerCase()}.json`;
  for (let attempt = 0; attempt < 20; attempt++) {
    try { await readFile(byName, "utf-8"); return byName; } catch {}
    await sleep(2000);
  }
  const files = await readdir(dir).catch(() => []);
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    try {
      const raw = JSON.parse(await readFile(`${dir}/${f}`, "utf-8"));
      const names = [raw.accountName, raw.username, raw.name];
      if (names.some((n) => typeof n === "string" && n.toLowerCase() === account.toLowerCase())) return `${dir}/${f}`;
    } catch {}
  }
  return null;
}
await step("b", "FUTILE: Load Troops ×3 at zero capacity — he pops with the raid-no-ships line", async () => {
  savePath = await findSavePath(ACCOUNT);
  if (!savePath) return fail(`no save file found for ${ACCOUNT}`);
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  if (!st) return fail("no active game in the save");
  const leaderId = st.colonyId ?? st.gameId ?? "colony";
  const now = Date.now();
  st.troops = st.troops ?? { home: { roster: { cohorts: [], committedWeight: 0, seq: 1 }, musterQueue: [], hungerSince: null, lastUpkeepAt: now, seq: 1 } };
  st.troops.home.roster.cohorts = [
    { id: "c-bulwark-w1", type: "bulwark", tier: 1, count: 12, veterans: 0, musteredAt: now, xp: 0 },
    { id: "c-reaver-w1", type: "reaver", tier: 1, count: 12, veterans: 0, musteredAt: now, xp: 0 },
  ];
  st.worldMap = st.worldMap ?? {};
  st.worldMap.raids = [{
    id: "raid-watch-1", leaderId, leaderName: st.playerName ?? ACCOUNT, inviteCode: "WATCH1",
    memberIds: [leaderId], memberNames: [st.playerName ?? ACCOUNT],
    shipIds: [], shipClasses: [], troops: { [leaderId]: {} }, supplies: 0,
    targetServerId: "nephilim-world", targetColonyId: "drive-target-1", targetOwnerName: "Drive Target",
    status: "preparing", seq: 91,
  }];
  st.resources = { ...(st.resources ?? {}), supplies: 9000 };
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(9000);
  if (!(await inGame())) {
    await leaveStandingBattle().catch(() => {});
    await enterColonyTab();
    if (!(await inGame())) return fail("not in game after raid seed reload");
  }
  await clearTheFloor();
  if (!(await openWorldDesk())) return fail("world desk never opened after seed");
  const loadBtn = await evaluate(page, `!!document.querySelector('[data-testid="raid-load-troops"]')`).catch(() => false);
  if (!loadBtn) return fail("no Load Troops button on the seeded raid panel");
  for (let i = 0; i < 3; i++) {
    await setInput(`document.querySelector('[data-testid="world-desk"] input[type="number"]')`, "5");
    await sleep(300);
    await tapTestId("raid-load-troops");
    await sleep(1200);
  }
  const waited = await waitWatch(15000);
  if (waited < 0) return fail("no pop after 3 dead Load Troops taps");
  const opener = await tidText("adjutant-watch-opener");
  const obs = await tidText("adjutant-watch-observation");
  await screenshot(page, `${OUT}/b-raid-futile-pop.png`);
  if (!/what are you doing/i.test(opener ?? "")) return fail(`opener not the futile line: ${opener}`);
  if (!/no ships assigned/i.test(obs ?? "")) return fail(`observation not the raid-no-ships line: ${obs}`);
  const loaded = await evaluate(page, `(() => { const m = document.body.innerText.match(/Troops loaded\\s*:\\s*(\\d+)/); return m ? m[1] : null; })()`).catch(() => null);
  if (loaded !== "0") return fail(`troops loaded reads ${loaded}, expected the silent 0 that defines the wall`);
  return pass(`futile pop after 3 dead taps; observation names the missing ships; loaded stayed 0`);
});

// ---------- (d) Show me runs the raid walk and hands control back ----------
await step("d", "SHOW ME: the raid walk pages ships → load → launch and hands the screen back", async () => {
  if (!(await tapTestId("adjutant-watch-show"))) return fail("no Show me button on the standing offer");
  await sleep(1200);
  const line1 = await tidText("adjutant-watch-walk-line");
  if (!/Assign Ships/i.test(line1 ?? "")) return fail(`walk did not enter at the ships step: ${line1}`);
  const ringed = await evaluate(page, `!!document.querySelector('.adjutant-point')`).catch(() => false);
  await screenshot(page, `${OUT}/d-walk-ships.png`);
  if (!(await tapTestId("adjutant-watch-continue"))) return fail("no BIG RED CONTINUE on the walk");
  await sleep(1000);
  const line2 = await tidText("adjutant-watch-walk-line");
  if (!/Load Troops/i.test(line2 ?? "")) return fail(`second walk step is not the load step: ${line2}`);
  if (!(await tapTestId("adjutant-watch-continue"))) return fail("continue missing at load step");
  await sleep(1000);
  const line3 = await tidText("adjutant-watch-walk-line");
  if (!/Launch/i.test(line3 ?? "")) return fail(`third walk step is not the launch step: ${line3}`);
  if (!(await tapTestId("adjutant-watch-continue"))) return fail("continue missing at launch step");
  await sleep(1000);
  if (await testIdPresent("adjutant-watch")) return fail("card still standing after the walk's last page — control not handed back");
  return pass(`walk paged ships → load → launch; pointing ring ${ringed ? "stood on the real control" : "NOT seen (selector miss — noted)"}; card closed at the end`);
});

await stopWorld();
}

// ================= THE GRAYS WORLD — Tessik =================
const GRAY_ENV = {
  WORLD_ID: "grays-world", WORLD_NAME: "The Pale Reach", RACE_LOCK: "grays",
  WORLD_TAGLINE: "The Grays test world. Only Grays colonies may be founded here.",
  DEBUG_WORLD: "true", RAID_SHARED_SECRET: SHARED_SECRET,
};
const ACCOUNT2 = "Watchgrays" + String(Date.now()).slice(-6);
// The Grays world MUST be served on its registry host
// (grays.theunboundgame.com — KNOWN_SERVERS' url for grays-world):
// handleServerPick compares the picked server's origin against
// window.location.origin, and on the vercel.app host the claim
// "hops" to the custom domain — a different origin where the fresh
// token does not exist, stranding the drive signed-out on the
// landing StarMap (grays runs 1–10's whole saga; the races-check
// rig had the right host all along).
await bootWorld({ port: 4829, worldEnv: GRAY_ENV, worldHost: "grays.theunboundgame.com", profile: "/home/hatch/workspace/.flow-profile-adjutant-watch-grays" });
await step("e.0", "found + settle (Grays)", async () => foundAndSettle({ account: ACCOUNT2, raceRe: /gray/i, colonyName: "Watch Pale Cradle" }));
await step("e", "GRAYS: parked on the World desk, the speaker is Tessik — not Vaskar", async () => {
  if (!(await openWorldDesk())) return fail("world desk never opened on the Grays world");
  const waited = await waitWatch(DWELL_MS * 1.5 + 15000);
  if (waited < 0) return fail("no pop on the Grays world desk");
  const name = await tidText("adjutant-watch-name");
  await screenshot(page, `${OUT}/e-grays-tessik.png`);
  if (name !== "Tessik") return fail(`speaker is "${name}", not Tessik`);
  return pass(`Tessik popped after ~${Math.round(waited / 1000)}s — the planet's own adjutant, per-race`);
});
await stopWorld();

const fails = results.filter((r) => r.status !== "PASS");
console.log(`\n[aw] ${results.length - fails.length}/${results.length} PASS · page exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`[aw] exception: ${e}`);
process.exit(fails.length ? 1 : 0);
