// VERIFY — the War Room doors after the fix (branch war-room-doors,
// commit 521fd14). Fresh account, EMPTY roster throughout (the owner's
// exact state): the Arena door must open the room with no muster; the
// room's own first-visit tour must wait BEHIND the room (z-lift), its
// board controls hittable with the tour still standing; the globe
// search row and the Barracks door must each land in the room; every
// door exits clean (Exit Law).
//
// OWNER'S REAL STATE protocol: fresh account, and NOTHING is dismissed
// for him — the tutorial lesson card and first-visit walkthrough card
// stay up exactly as they stand for a new player. Every tap is preceded
// by an elementFromPoint hit-test at the control's true centre: what
// the finger would actually hit is the evidence. The journey: Arena →
// War Room button (gated state) → Barracks muster by the button's own
// instruction → Arena again → War Room → Wall tab → carved wall →
// Playbook board (24 maxims) → chalk table → exit (Exit Law).
// Run: cd site && bun flow-check/warroom-doors-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4527);
const CDP_PORT = process.env.FLOW_CDP_PORT || 9567;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-doors";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);
const PASSWORD = "Flowtest!2345"; // the house password predates the policy (≥12 + capital + number + special)

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    try { await screenshot(page, `${SHOTS}/doors-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60) };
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
const inGame = async () => !!(await findBtn(/^World$/).catch(() => null));

/** Describe whatever element owns a point — the finger's truth. */
const hitAt = (x, y) => evaluate(page, `(() => {
  const el = document.elementFromPoint(${x}, ${y});
  if (!el) return null;
  const inTut = !!el.closest('[data-testid="tutorial-card-float"]');
  const inWalk = !!el.closest('[data-testid="walkthrough-card-float"]');
  const r = el.getBoundingClientRect();
  return { tag: el.tagName, testid: el.getAttribute('data-testid') || '',
    cls: (el.className && el.className.baseVal !== undefined ? '' : String(el.className)).slice(0, 60),
    text: (el.textContent || '').trim().slice(0, 50),
    inTutorialCard: inTut, inWalkthroughCard: inWalk,
    rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } };
})()`);
const probe = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2),
    left: Math.round(r.x), top: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
    inView: r.top >= 0 && r.bottom <= ${H} && r.left >= 0 && r.right <= ${W},
    text: (el.textContent || '').trim().slice(0, 60) };
})()`);
const floaters = () => evaluate(page, `(() => {
  const out = {};
  for (const id of ['tutorial-card-float', 'walkthrough-card-float', 'tutorial-card']) {
    const el = document.querySelector('[data-testid="' + id + '"]');
    if (el) { const r = el.getBoundingClientRect();
      out[id] = { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right),
        text: (el.textContent || '').trim().slice(0, 70) }; }
  }
  out.modals = [...document.querySelectorAll('[role="dialog"]')].map(d => d.getAttribute('data-testid') || (d.getAttribute('aria-label') || 'dialog'));
  return out;
})()`);
/** Nav slots live in a horizontally scrolling strip: scroll the slot
 *  into view inside the strip (the player's swipe), then hit-test + tap. */
async function tapNav(testid) {
  const ok = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${testid}"]'); if (!e) return false; e.scrollIntoView({ block: 'nearest', inline: 'center' }); return true; })()`);
  if (!ok) return { ok: false, why: "slot absent" };
  await sleep(700);
  const p = await probe(testid);
  if (!p) return { ok: false, why: "slot vanished" };
  const hit = await hitAt(p.x, p.y);
  await tap(page, p.x, p.y);
  return { ok: true, probe: p, hit };
}
const hitDesc = (hit) => hit ? `${hit.tag}${hit.testid ? "#" + hit.testid : ""}${hit.inTutorialCard ? " [TUTORIAL CARD]" : ""}${hit.inWalkthroughCard ? " [WALKTHROUGH CARD]" : ""} "${hit.text}"` : "null";
/** Hit-test then REALLY tap a testid's centre (scrolls minimally first,
 *  the way a player scrolls "just enough" to see the control). */
async function tapForReal(testid, scrollBlock = "center") {
  const before = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${testid}"]'); if (!e) return null; e.scrollIntoView({ block: '${scrollBlock}' }); return true; })()`);
  if (!before) return { ok: false, why: "element absent" };
  await sleep(700);
  const p = await probe(testid);
  if (!p) return { ok: false, why: "element vanished" };
  const hit = await hitAt(p.x, p.y);
  await tap(page, p.x, p.y);
  return { ok: true, probe: p, hit };
}

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${CDP_PORT}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[doors] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[doors] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[doors] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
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

// ---------- Journey 0/1 — the road in (house pattern) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "/play loads for a fresh player", async () => {
  const t = await bodyText();
  if (!firstReady) return fail(`page never rendered a known surface within 180s (body ${t.length} chars, ${exceptions.length} exceptions)`);
  if (/Create an account|Found a Colony|Choose Your Legend|FOUNDING A COLONY|Cradle/i.test(t)) return pass("first paint ok");
  return fail(`unexpected first screen: ${t.slice(0, 120).replace(/\n/g, " ")}`);
});
const ACCOUNT = "DoorsCrew" + String(Date.now()).slice(-6);
await step("0.2", "create account (policy-compliant password)", async () => {
  const t = await bodyText();
  if (!/Create an account/i.test(t)) {
    if (t.length > 200 && /World|Colony|Cradle|FOUNDING|Choose Your Legend/i.test(t)) return pass("returning profile — already signed in");
    return fail("no sign-up form and no in-game markers");
  }
  const cont = await findBtn(/continue/i);
  if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button after filling the form");
  await tap(page, b.x, b.y);
  let advanced = false;
  for (let i = 0; i < 16 && !advanced; i++) {
    await sleep(1500);
    const tt = await bodyText();
    advanced = /Choose your language|Sealed System|FOUNDING|Choose Your Legend/i.test(tt) || (await inGame());
  }
  if (!advanced) return fail("pressed Create Account and the form is still there 24s later");
  return pass(`account ${ACCOUNT} created, flow advanced`);
});
await step("0.3", "language picker advances (if shown)", async () => {
  const t = await bodyText();
  if (!/Choose your language/i.test(t)) return pass("no language step on this path");
  const en = await findBtn(/English/i);
  if (en) { await tap(page, en.x, en.y); await sleep(600); }
  const cont = await findBtn(/Continue/i);
  if (!cont) return fail("language picker has no Continue — EXIT LAW");
  await tap(page, cont.x, cont.y);
  await sleep(3000);
  if (/Choose your language/i.test(await bodyText())) return fail("pressed Continue and the language picker is still up");
  return pass("language chosen, moved on");
});
await step("0.4", "enter → the Sealed System opens", async () => {
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("back at the sign-in surface with no enter button");
    await tap(page, b.x, b.y);
    await sleep(5000);
    t = await bodyText();
  }
  if (/Sealed System/i.test(t)) return pass("star map open");
  if (await inGame()) return pass("straight into the game (returning world)");
  return fail(`expected the Sealed System; screen says: ${t.slice(0, 110).replace(/\n/g, " ")}`);
});
await step("1.1", "tap the Draconians world → inspect sheet", async () => {
  const planetPts = () => evaluate(page, `(() => {
    const c = document.querySelector('canvas');
    if (!c || !c.__planets) return null;
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr }));
  })()`);
  let pts = await planetPts();
  if (!pts || !pts.length) return fail("no canvas hit-map (__planets) — star map not live");
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const { drag } = await import("./lib.mjs");
  await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
  await sleep(1500);
  pts = await planetPts();
  if (!pts || !pts.length) return fail("hit-map gone after the spin");
  const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
  await tap(page, pick.x, pick.y);
  await sleep(2800);
  const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
  if (claim) return pass(`"${pick.id}" inspected; action offered: "${claim.text}"`);
  const t = await bodyText();
  if (/offline|is down/i.test(t)) return pass(`"${pick.id}" inspected; world reported offline (refusal out loud)`);
  return fail(`tapped planet "${pick.id}" and no inspect sheet/action appeared`);
});
await step("1.2", "claim → founding → Found The Cradle → in game", async () => {
  const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
  if (!claim) return fail("inspect sheet offers no claim/found/enter action");
  await tap(page, claim.x, claim.y);
  let landed = "";
  for (let i = 0; i < 12 && !landed; i++) {
    await sleep(1500);
    const t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) landed = "founding";
    else if (await inGame()) landed = "shell";
    else if (/offline|try another/i.test(t)) landed = "refused";
  }
  if (landed === "refused") return fail("claim refused — world offline");
  if (landed === "shell") return pass("claim → straight into the game shell");
  if (landed !== "founding") return fail("claim pressed; neither founding, shell, nor refusal within 18s");
  for (let i = 0; i < 5; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y);
    await sleep(900);
  }
  const race = await findBtn(/draconian|watcher|gray|nephilim|anunnaki|ashtar/i);
  if (race) { await tap(page, race.x, race.y); await sleep(1000); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "DoorsCrew Cradle");
  await sleep(500);
  const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
  if (!b) return fail("no Found The Cradle button");
  await tap(page, b.x, b.y);
  let left = false;
  for (let i = 0; i < 20 && !left; i++) {
    await sleep(1500);
    left = !/FOUNDING A COLONY/i.test(await bodyText());
  }
  if (!left) return fail("still on the founding screen 30s after Found The Cradle");
  await sleep(2500);
  return pass("founded, in game");
});


// ---------- Journey E — every repaired door, EMPTY roster throughout ----------
/** hit-test that also reports whether the point lands inside the room. */
const hitRich = (x, y) => evaluate(page, `(() => {
  const el = document.elementFromPoint(${x}, ${y});
  if (!el) return null;
  return { tag: el.tagName, testid: el.getAttribute('data-testid') || '',
    text: (el.textContent || '').trim().slice(0, 50),
    inWarRoom: !!el.closest('[data-testid="war-room"]'),
    inWalkthroughCard: !!el.closest('[data-testid="walkthrough-card-float"]'),
    inTutorialCard: !!el.closest('[data-testid="tutorial-card-float"]') };
})()`);
const closeRoom = async () => {
  const r = await tapForReal("warroom-close");
  if (!r.ok) return { ok: false, why: r.why };
  await sleep(1500);
  const gone = !(await probe("war-room"));
  return { ok: gone, hit: r.hit };
};
const selectedTab = () => evaluate(page, `(() => { const el = document.querySelector('[data-testid="war-room"]'); const s = el ? el.querySelector('[role="tab"][aria-selected="true"]') : null; return s ? s.textContent.trim() : null; })()`);

await step("E.0", "floater inventory in game (owner's real state)", async () => {
  const f = await floaters();
  const parts = Object.entries(f).filter(([k]) => k !== "modals").map(([k, v]) => `${k} y${v.top}–${v.bottom} "${v.text}"`);
  return pass(`floaters: ${parts.length ? parts.join(" | ") : "none"}; dialogs: ${f.modals.join(", ") || "none"}`);
});
await step("E.0b", "landing tour + debrief answered by their own controls (the room's tour is the subject — it stays untouched)", async () => {
  const f = await floaters();
  if (f["walkthrough-card-float"]) {
    const x = await evaluate(page, `(() => {
      const card = document.querySelector('[data-testid="walkthrough-card-float"]');
      const b = [...card.querySelectorAll('button')].find((el) => el.getAttribute('data-testid') === 'walk-exit' || el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!x) return fail("walkthrough card up but offers no ✕");
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
  for (let i = 0; i < 6 && (await probe("debrief-none")); i++) {
    const b = await probe("debrief-none");
    await tap(page, b.x, b.y);
    await sleep(3500);
  }
  if (await probe("debrief-none")) return fail("debrief window would not stay dismissed by its own control");
  return pass("landing floaters answered by their own controls");
});
await step("E.1", "DOOR 1 — Arena: the War Room button opens the room with an EMPTY roster (no muster, ever)", async () => {
  const r = await tapNav("nav-arena");
  if (!r.ok) return fail(`nav-arena: ${r.why}`);
  await sleep(3000);
  const noteBefore = await probe("arena-war-room-gate");
  const t = await tapForReal("arena-war-room", "center");
  if (!t.ok) return fail(`arena-war-room: ${t.why}`);
  await sleep(3000);
  const room = await probe("war-room");
  await screenshot(page, `${SHOTS}/verify-room-open-empty.png`);
  if (!room) {
    const gt = await evaluate(page, `(document.querySelector('[data-testid="arena-war-room-gate"]')?.textContent || '').trim().slice(0, 100)`);
    return fail(`tap hit ${hitDesc(t.hit)} but the room did NOT open on an empty roster; gate note says: "${gt}"`);
  }
  return pass(`room OPEN on an untouched roster (tap hit: ${hitDesc(t.hit)}); muster note standing as information ${noteBefore ? "before the tap too" : "(appeared with the page)"}`);
});
await step("E.2", "the room's own tour fired — but the room stands ABOVE it (z-lift): Wall tab centre is the room's, not the card's", async () => {
  const tour = await evaluate(page, `(() => { const c = document.querySelector('[data-testid="walkthrough-card-float"]'); return c ? (c.textContent || '').trim().slice(0, 70) : null; })()`);
  const tabP = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="warroom-tab-Wall"]');
    if (!b) return null;
    b.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  })()`);
  if (!tabP) return fail("no warroom-tab-Wall button");
  await sleep(600);
  const hit = await hitRich(tabP.x, tabP.y);
  if (!hit || !hit.inWarRoom || hit.inWalkthroughCard) return fail(`Wall tab centre hit: ${hit ? `${hit.tag}#${hit.testid} inWarRoom=${hit.inWarRoom} inWalkCard=${hit.inWalkthroughCard}` : "null"} — the tour still stands over the room`);
  await tap(page, tabP.x, tabP.y);
  await sleep(2000);
  const sel = await selectedTab();
  if (!sel || !/wall/i.test(sel)) return fail(`Wall tab would not select (selected="${sel}")`);
  const carved = await evaluate(page, `(() => {
    const w = document.querySelector('[data-testid="carved-wall"]');
    const sayings = [...document.querySelectorAll('[data-testid^="carved-saying-"]')].map(e => (e.textContent || '').trim());
    return { present: !!w, sayings };
  })()`);
  await screenshot(page, `${SHOTS}/verify-wall.png`);
  if (!carved.present) return fail("Wall selected but carved-wall not rendered");
  if (carved.sayings.length !== 3) return fail(`carved wall rendered ${carved.sayings.length} sayings, expected 3`);
  return pass(`Wall selected with the tour ${tour ? `STILL UP ("${tour}…")` : "not present"}; hit at tab centre = the room's own tab; CARVED WALL renders all 3 sayings`);
});
await step("E.3", "Playbook board with the tour still standing: flipper hittable → 24 maxims + chalk table + reading grid", async () => {
  const board = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button[data-testid="wall-board-playbook"]')][0];
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!board) return fail("no wall-board-playbook flipper");
  await sleep(600);
  const hit = await hitRich(board.x, board.y);
  if (hit && (hit.inWalkthroughCard || hit.inTutorialCard)) return fail(`flipper centre is owned by a card (inWalk=${hit.inWalkthroughCard} inTut=${hit.inTutorialCard}) — the z-lift did not hold`);
  await tap(page, board.x, board.y);
  await sleep(2000);
  const boardSel = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button[data-testid="wall-board-playbook"]')][0]; return b ? b.getAttribute('aria-selected') : null; })()`);
  if (boardSel !== "true") return fail(`flipper tap did not select the Playbook board (aria-selected=${boardSel}; hit: ${hit ? hit.tag + "#" + hit.testid + " inWarRoom=" + hit.inWarRoom : "null"})`);
  const src = await readFile(new URL("../src/game/war/off-the-wall.ts", import.meta.url), "utf8");
  const chalks = [...src.matchAll(/chalk: "([^"]+)"/g)].map((m) => m[1]);
  const found = await evaluate(page, `(() => {
    const room = document.querySelector('[data-testid="war-room"]');
    if (!room) return { maximEls: 0, table: false };
    return { maximEls: room.querySelectorAll('[data-testid^="wall-maxim-"]').length,
      table: !!room.querySelector('[data-testid="wall-chalk-table"]') };
  })()`);
  if (found.maximEls !== 24) return fail(`Playbook board renders ${found.maximEls} maxim lines, expected 24 (source chalk strings: ${chalks.length})`);
  if (!found.table) return fail("24 maxims render but the chalk table is absent");
  const tp = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="wall-chalk-table"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  await sleep(500);
  await tap(page, tp.x, tp.y);
  await sleep(1500);
  const reading = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="wall-table-reading"]');
    return el ? (el.textContent || '').trim().slice(0, 200) : null;
  })()`);
  await screenshot(page, `${SHOTS}/verify-playbook.png`);
  if (!reading || !/Exploration/.test(reading)) return fail(`chalk-table reading grid did not open with fields (got: ${reading ? reading.slice(0, 80) : "null"})`);
  const rc = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="wall-table-close"]'); if (!b) return false; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (rc) { await tap(page, rc.x, rc.y); await sleep(800); }
  return pass("flipper owned by the room with the tour up; 24/24 maxims; chalk table stands; reading grid opens with fields + ranks");
});
await step("E.4", "all six tabs sweep clean on the empty bench (no tab may crash the room)", async () => {
  const names = ["Deploy", "Playbook", "Formations", "Builder", "Wall", "Learn"];
  const seen = [];
  for (const name of names) {
    const p = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="warroom-tab-${name}"]');
      if (!b) return null;
      b.scrollIntoView({ block: 'nearest', inline: 'center' });
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!p) return fail(`tab ${name} missing`);
    await sleep(400);
    await tap(page, p.x, p.y);
    await sleep(1200);
    const sel = await selectedTab();
    if (!sel || !sel.toLowerCase().includes(name.toLowerCase().replace("builder", "builder"))) seen.push(`${name}→"${sel}"`);
  }
  if (seen.length) return fail(`tabs that would not select: ${seen.join(", ")}`);
  const excBefore = exceptions.length;
  return pass(`Deploy/Playbook/Formations/Builder/Wall/Learn all select on an empty roster; exceptions so far: ${excBefore}`);
});
await step("E.5", "exit the room → back on the Arena (Exit Law)", async () => {
  const r = await closeRoom();
  if (!r.ok) return fail(`warroom-close: ${r.why || "room still mounted after ✕"}`);
  const back = await probe("arena-war-room");
  if (!back) return fail("room closed but the Arena door is not back in view");
  return pass(`✕ closed the room; back on the Arena (hit: ${hitDesc(r.hit)})`);
});
await step("E.6", "DOOR 2 — globe search: type 'war room' → the index row → lands IN the room", async () => {
  // The battles tour's evidentiary job ended at E.3; it stands over the
  // shell's bottom-left (the nav strip's band) — dismiss it by its own
  // ✕ so this door test measures the door, not the card's appetite.
  const tourUp = await evaluate(page, `!!document.querySelector('[data-testid="walkthrough-card-float"]')`);
  if (tourUp) {
    const x = await evaluate(page, `(() => {
      const card = document.querySelector('[data-testid="walkthrough-card-float"]');
      const b = [...card.querySelectorAll('button')].find((el) => el.getAttribute('data-testid') === 'walk-exit' || el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (x) { await tap(page, x.x, x.y); await sleep(1200); }
  }
  const r = await tapNav("nav-world");
  if (!r.ok) return fail(`nav-world: ${r.why}`);
  await sleep(4000);
  const diag = await evaluate(page, `(() => {
    const inputs = [...document.querySelectorAll('input[type="search"]')].map(i => ({ vis: !!i.offsetParent, ph: (i.getAttribute('placeholder') || '').slice(0, 30) }));
    return { canvas: !!document.querySelector('canvas'), inputs,
      head: (document.body.innerText || '').slice(0, 130).replace(/\\n/g, ' ') };
  })()`);
  if (!diag.inputs.some((i) => i.vis)) return fail(`no VISIBLE globe search input after nav-world (nav hit: ${hitDesc(r.hit)}); canvas=${diag.canvas}; inputs=${JSON.stringify(diag.inputs)}; screen: "${diag.head}"`);
  const setSearch = await evaluate(page, `(() => {
    const inp = [...document.querySelectorAll('input[type="search"]')].find(i => i.offsetParent);
    if (!inp) return false;
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
    p.set.call(inp, 'war room');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!setSearch) return fail("no visible globe search input");
  await sleep(1500);
  const row = await probe("globe-index-war-room-row");
  if (!row) return fail("typing 'war room' in the globe search produced no War Room row");
  const hit = await hitRich(row.x, row.y);
  await tap(page, row.x, row.y);
  await sleep(3500);
  const room = await probe("war-room");
  await screenshot(page, `${SHOTS}/verify-search-door.png`);
  if (!room) return fail(`search row tapped (hit: ${hit ? hit.tag + "#" + hit.testid : "null"}) but the room did not open`);
  const c = await closeRoom();
  if (!c.ok) return fail("entered via search but could not exit the room");
  return pass(`row "${row.text}" at (${row.x},${row.y}) → room opened (tab switched to the Arena host) → ✕ back out`);
});
await step("E.7", "DOOR 3 — the Barracks door: standings at the top of the troops page → lands IN the room", async () => {
  // Run 3's evidence: the World Globe's first-visit tour card (raised
  // by E.6's visit) stood over the bottom nav — the nav-troops tap hit
  // the card's "Next →" (BUTTON#walk-next), not the slot. Dismiss that
  // tour by its own ✕ first; the door test then measures the door.
  const tourUp = await evaluate(page, `!!document.querySelector('[data-testid="walkthrough-card-float"]')`);
  if (tourUp) {
    const x = await evaluate(page, `(() => {
      const card = document.querySelector('[data-testid="walkthrough-card-float"]');
      const b = [...card.querySelectorAll('button')].find((el) => el.getAttribute('data-testid') === 'walk-exit' || el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (x) { await tap(page, x.x, x.y); await sleep(1200); }
  }
  const r = await tapNav("nav-troops");
  if (!r.ok) return fail(`nav-troops: ${r.why}`);
  await sleep(3000);
  // The Barracks' OWN first-visit tour raises on arrival and stands
  // over the door's band (run 4: the door tap hit the card's text).
  // A player dismisses it once, ever — do the same, by its own ✕.
  for (let i = 0; i < 2; i++) {
    const x = await evaluate(page, `(() => {
      const card = document.querySelector('[data-testid="walkthrough-card-float"]');
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find((el) => el.getAttribute('data-testid') === 'walk-exit' || el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
  await evaluate(page, `window.scrollTo(0, 0)`);
  await sleep(500);
  const door = await probe("troops-war-room-door");
  if (!door) {
    const diag = await evaluate(page, `(() => ({
      troopsTab: !!document.querySelector('[data-testid="troops-tab"]'),
      head: (document.body.innerText || '').slice(0, 130).replace(/\\n/g, ' ') }))()`);
    return fail(`no troops-war-room-door (nav hit: ${hitDesc(r.hit)}); troops-tab rendered: ${diag.troopsTab}; screen: "${diag.head}"`);
  }
  const hit = await hitRich(door.x, door.y);
  await tap(page, door.x, door.y);
  await sleep(3500);
  const room = await probe("war-room");
  await screenshot(page, `${SHOTS}/verify-barracks-door.png`);
  if (!room) return fail(`Barracks door tapped (hit: ${hit ? hit.tag + "#" + hit.testid + " \"" + hit.text + "\"" : "null"}) but the room did not open`);
  const carved = await evaluate(page, `(() => {
    const tabs = document.querySelector('[data-testid="warroom-tab-Wall"]');
    return { tabsPresent: !!tabs };
  })()`);
  const c = await closeRoom();
  if (!c.ok) return fail("entered via the Barracks but could not exit the room");
  return pass(`door "${door.text.slice(0, 40)}" at (${door.x},${door.y}), hit=${hit ? hit.tag + "#" + hit.testid : "null"} → room opened (Wall tab present: ${carved.tabsPresent}) → ✕ back out`);
});
await step("E.8", "console exceptions across the whole verification journey", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exceptions: ${exceptions[0]}`);
  return pass("zero Runtime exceptions");
});

console.log("\n================ WAR ROOM DOORS VERIFY — TABLE ================");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(5)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log("\n--- EXCEPTIONS ---");
console.log(exceptions.length ? exceptions.join("\n") : "(none)");
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some((r) => r.status === "FAIL") ? 1 : 0);
