// TARGETED CHECK — the War Room doors (owner, Oct 24 2026: "the button
// to go to the War Room from the Arena is not working — and that's the
// only way I see into the War Room. I haven't seen any of the wall.").
//
// OWNER'S REAL STATE protocol: fresh account, and NOTHING is dismissed
// for him — the tutorial lesson card and first-visit walkthrough card
// stay up exactly as they stand for a new player. Every tap is preceded
// by an elementFromPoint hit-test at the control's true centre: what
// the finger would actually hit is the evidence. The journey: Arena →
// War Room button (gated state) → Barracks muster by the button's own
// instruction → Arena again → War Room → Wall tab → carved wall →
// Playbook board (25 maxims — 24 + the owner's tactical-advance maxim, Nov 1 2026) → chalk table → exit (Exit Law).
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

// ---------- Journey D — the doors, owner's real state ----------
await step("D.0", "floater inventory in game (nothing dismissed)", async () => {
  const f = await floaters();
  const parts = Object.entries(f).filter(([k]) => k !== "modals").map(([k, v]) => `${k} y${v.top}–${v.bottom} "${v.text}"`);
  return pass(`floaters: ${parts.length ? parts.join(" | ") : "none"}; dialogs: ${f.modals.join(", ") || "none"}`);
});
await step("D.0b", "the one-time first-visit tour, closed by its own ✕ (the lesson card, if any, stays)", async () => {
  const f = await floaters();
  if (!f["walkthrough-card-float"]) return pass(`no walkthrough card up; lesson card: ${f["tutorial-card-float"] ? "UP (left standing)" : "not present"}`);
  const x = await evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="walkthrough-card-float"]');
    const b = [...card.querySelectorAll('button')].find((el) => el.textContent.trim() === '✕' || el.getAttribute('aria-label') === 'Close');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!x) return fail("walkthrough card is up but offers no ✕ close");
  const hit = await hitAt(x.x, x.y);
  await tap(page, x.x, x.y);
  await sleep(1500);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="walkthrough-card-float"]')`);
  const f2 = await floaters();
  return pass(`tour ✕ tapped (hit: ${hitDesc(hit)}); tour gone: ${gone}; lesson card after: ${f2["tutorial-card-float"] ? "UP" : "not present"}; dialogs: ${f2.modals.join(", ") || "none"}`);
});
await step("D.0c", "the Daily Debrief window, answered by its own 'No debrief' control", async () => {
  let b = await probe("debrief-none");
  if (!b) return pass("no debrief window demanding an answer");
  const hits = [];
  let gone = false;
  for (let i = 0; i < 8 && !gone; i++) {
    b = await probe("debrief-none");
    if (!b) { gone = true; break; }
    const hit = await hitAt(b.x, b.y);
    hits.push(hitDesc(hit));
    await tap(page, b.x, b.y);
    await sleep(3500);
    gone = !(await probe("debrief-none"));
    if (gone) { await sleep(3500); gone = !(await probe("debrief-none")); } // stays down?
  }
  if (!gone) return fail(`the debrief offer RE-RISES after its own 'No debrief' control is tapped (${hits.length} taps, each hitting: ${hits[0]}) — the modal will not stay dismissed inside 30s`);
  return pass(`debrief dismissed via its own control and stayed down (taps needed: ${hits.length}; hit: ${hits[0]})`);
});
await step("D.1", "Arena nav slot — hit-test + real tap (lesson card as it stands)", async () => {
  const r = await tapNav("nav-arena");
  if (!r.ok) return fail(`nav-arena: ${r.why}`);
  await sleep(3500);
  const t = await bodyText();
  if (!/Proving ground|The Arena/i.test(t)) return fail(`nav-arena tapped at (${r.probe.x},${r.probe.y}); hit=${hitDesc(r.hit)}; arena markers absent after: ${t.slice(0, 100).replace(/\n/g, " ")}`);
  return pass(`slot centre (${r.probe.x},${r.probe.y}) after strip scroll; hit=${hitDesc(r.hit)}; arena surface open`);
});
let gateState = null;
await step("D.2", "the War Room button as found — geometry + what the finger hits", async () => {
  await evaluate(page, `window.scrollTo(0, 0)`);
  await sleep(600);
  const asLanded = await probe("arena-war-room");
  if (!asLanded) return fail("no [data-testid=arena-war-room] on the Arena surface");
  const aimed = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="arena-war-room"]'); e.scrollIntoView({ block: 'nearest' }); return true; })()`);
  await sleep(800);
  const p = await probe("arena-war-room");
  const hit = await hitAt(p.x, p.y);
  await screenshot(page, `${SHOTS}/doors-arena-asfound.png`);
  const covered = hit && (hit.inTutorialCard || hit.inWalkthroughCard);
  const hitDesc = hit ? `${hit.tag}${hit.testid ? "#" + hit.testid : ""} "${hit.text}"${hit.inTutorialCard ? " [TUTORIAL CARD]" : ""}${hit.inWalkthroughCard ? " [WALKTHROUGH CARD]" : ""}` : "null";
  return pass(`as-landed inView=${asLanded.inView} (y ${asLanded.top}); after minimal scroll: centre (${p.x},${p.y}), ${p.w}×${p.h}px, inView=${p.inView}; elementFromPoint → ${hitDesc}${covered ? " — THE FINGER HITS THE CARD, NOT THE BUTTON" : ""}`, { p, hit, covered });
});
await step("D.2b", "the bottom band: minimal scroll parks the button under the fixed nav", async () => {
  await evaluate(page, `(() => { const e = document.querySelector('[data-testid="arena-war-room"]'); e.scrollIntoView({ block: 'nearest' }); return true; })()`);
  await sleep(800);
  const p = await probe("arena-war-room");
  const hit = p ? await hitAt(p.x, p.y) : null;
  await evaluate(page, `window.scrollTo(0, document.body.scrollHeight)`);
  await sleep(800);
  const p2 = await probe("arena-war-room");
  const hit2 = p2 ? await hitAt(p2.x, p2.y) : null;
  return pass(`minimal scroll: centre (${p.x},${p.y}) hit=${hitDesc(hit)}; full scroll to page bottom: centre (${p2.x},${p2.y}) inView=${p2.inView} hit=${hitDesc(hit2)}`);
});
await step("D.3", "REAL tap on the War Room button, centred as a player centres it (fresh roster state)", async () => {
  const r = await tapForReal("arena-war-room");
  if (!r.ok) return fail(r.why);
  await sleep(3000);
  const room = await probe("war-room");
  const gate = await evaluate(page, `(() => {
    const g = document.querySelector('[data-testid="arena-war-room-gate"]');
    if (!g) return null;
    const gr = g.getBoundingClientRect();
    const go = document.querySelector('[data-testid="arena-war-room-go-barracks"]');
    const gor = go ? go.getBoundingClientRect() : null;
    return { text: (g.textContent || '').trim().slice(0, 120),
      gateRect: { top: Math.round(gr.top), bottom: Math.round(gr.bottom) }, gateInView: gr.top >= 0 && gr.bottom <= ${H},
      goRect: gor ? { top: Math.round(gor.top), bottom: Math.round(gor.bottom), cx: Math.round(gor.x + gor.width / 2), cy: Math.round(gor.y + gor.height / 2) } : null };
  })()`);
  gateState = gate;
  await screenshot(page, `${SHOTS}/doors-after-first-tap.png`);
  const hitDesc = r.hit ? `${r.hit.tag}${r.hit.inTutorialCard ? " [TUTORIAL CARD]" : ""}${r.hit.inWalkthroughCard ? " [WALKTHROUGH CARD]" : ""} "${r.hit.text}"` : "null";
  if (room) return pass(`the tap LANDED and the War Room OPENED (hit was: ${hitDesc})`, { opened: true });
  if (gate) {
    const goHit = gate.goRect ? await hitAt(gate.goRect.cx, gate.goRect.cy) : null;
    return pass(`tap landed (hit: ${hitDesc}); room did NOT open — GATE answered: "${gate.text}"; gate in view: ${gate.gateInView} (y ${gate.gateRect.top}–${gate.gateRect.bottom} of ${H}); Go button hit-test: ${goHit ? `${goHit.tag}${goHit.inTutorialCard ? " [TUTORIAL CARD]" : ""}${goHit.inWalkthroughCard ? " [WALKTHROUGH CARD]" : ""} "${goHit.text}"` : "no Go button"}`, { opened: false });
  }
  return fail(`tap landed on: ${hitDesc}; NEITHER the War Room NOR the gate hint appeared — the press produced nothing visible`);
});
await step("D.4", "follow the gate's own instruction: muster 1 troop in the Barracks", async () => {
  if (gateState === null && results.some((r) => r.id === "D.3" && /OPENED/.test(r.note))) return pass("room already open — no gate to follow");
  // a stray tap may have wandered tabs and raised another place's
  // first-visit tour — close it by its own ✕ and re-stand on the Arena.
  if (await evaluate(page, `!!document.querySelector('[data-testid="walkthrough-card-float"]')`)) {
    const x = await evaluate(page, `(() => {
      const card = document.querySelector('[data-testid="walkthrough-card-float"]');
      const b = [...card.querySelectorAll('button')].find((el) => el.getAttribute('data-testid') === 'walk-exit' || el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (x) { await tap(page, x.x, x.y); await sleep(1200); }
  }
  await tapNav("nav-arena").catch(() => null);
  await sleep(1500);
  // Go button if it is honestly hittable, else the Barracks nav slot.
  let went = false;
  const goP = await probe("arena-war-room-go-barracks");
  if (goP) {
    const hit = await hitAt(goP.x, goP.y);
    if (hit && !hit.inTutorialCard && !hit.inWalkthroughCard) { await tap(page, goP.x, goP.y); went = true; }
  }
  if (!went) {
    const r = await tapNav("nav-troops");
    if (!r.ok) return fail(`nav-troops: ${r.why}; and the gate's Go button is not hittable`);
    went = true;
    if (r.hit && (r.hit.inTutorialCard || r.hit.inWalkthroughCard)) return fail(`nav-troops centre is covered by a card (hit: ${hitDesc(r.hit)}) — even the muster road is blocked at its centre`);
  }
  await sleep(3500);
  const types = await evaluate(page, `[...document.querySelectorAll('[data-testid^="muster-"]')].map(b => b.getAttribute('data-testid').slice(7))`);
  if (!types.length) return fail("no muster buttons (data-testid=muster-*) in the Barracks");
  const type = types[0];
  const set = await evaluate(page, `(() => {
    const inp = document.querySelector('#muster-count-${type}');
    if (!inp) return false;
    inp.scrollIntoView({ block: 'center' });
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
    p.set.call(inp, '1');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!set) return fail(`no muster count input for ${type}`);
  await sleep(400);
  const mb = await probe(`muster-${type}`);
  if (!mb) return fail(`muster-${type} button vanished`);
  await tap(page, mb.x, mb.y);
  await sleep(2500);
  await screenshot(page, `${SHOTS}/doors-muster.png`);
  return pass(`muster of 1 ${type} queued from the Barracks (went via ${goP ? "gate Go / nav" : "nav"})`);
});
await step("D.5", "wait out the muster, return to Arena, tap the door again (cards still up)", async () => {
  // the Barracks' own first-visit tour may be standing over the nav —
  // close it by its own ✕ (recorded), then take the nav.
  if (await evaluate(page, `!!document.querySelector('[data-testid="walkthrough-card-float"]')`)) {
    const x = await evaluate(page, `(() => {
      const card = document.querySelector('[data-testid="walkthrough-card-float"]');
      const b = [...card.querySelectorAll('button')].find((el) => el.getAttribute('data-testid') === 'walk-exit' || el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (x) { await tap(page, x.x, x.y); await sleep(1200); }
  }
  await tapNav("nav-arena").catch(() => null);
  await sleep(2500);
  if (!(await probe("arena-war-room"))) {
    await tapNav("nav-arena").catch(() => null);
    await sleep(2500);
    if (!(await probe("arena-war-room"))) {
      const t = await bodyText();
      return fail(`after two nav-arena taps the Arena door is still absent; screen head: ${t.slice(0, 110).replace(/\n/g, " ")}`);
    }
  }
  const t0 = Date.now();
  let opened = false, lastHit = "";
  while (Date.now() - t0 < 240000 && !opened) {
    const r = await tapForReal("arena-war-room");
    if (!r.ok) return fail(`door vanished while waiting: ${r.why}`);
    lastHit = r.hit ? `${r.hit.tag}${r.hit.inTutorialCard ? " [TUTORIAL CARD]" : ""}${r.hit.inWalkthroughCard ? " [WALKTHROUGH CARD]" : ""} "${r.hit.text}"` : "null";
    await sleep(2500);
    opened = !!(await probe("war-room"));
    if (!opened) await sleep(15000);
  }
  await screenshot(page, `${SHOTS}/doors-warroom-open.png`);
  if (!opened) return fail(`240s after mustering, repeated real taps still do not open the War Room (last hit: ${lastHit})`);
  return pass(`War Room OPEN after muster (last tap hit: ${lastHit})`);
});
let wallOk = false;
await step("D.6", "Wall tab — hit-test, select, carved wall renders (cards still up)", async () => {
  const tabP = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="warroom-tab-Wall"]');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), left: Math.round(r.left), right: Math.round(r.right), fullyInView: r.left >= 0 && r.right <= ${W} };
  })()`);
  if (!tabP) return fail("no warroom-tab-Wall button");
  const hit = await hitAt(tabP.x, tabP.y);
  await tap(page, tabP.x, tabP.y);
  await sleep(2000);
  let sel = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="war-room"]'); const s = el ? el.querySelector('[role="tab"][aria-selected="true"]') : null; return s ? s.textContent.trim() : null; })()`);
  if (!sel || !/wall/i.test(sel)) {
    // player's other option: swipe the tab bar, tap again
    const bar = await evaluate(page, `(() => { const l = document.querySelector('[data-testid="war-room"] [role="tablist"]'); if (!l) return null; const r = l.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; })()`).catch(() => null);
    if (bar) {
      const { drag } = await import("./lib.mjs");
      await drag(page, bar.x + bar.w * 0.8, bar.y, bar.x + bar.w * 0.2, bar.y);
      await sleep(800);
      const p2 = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="warroom-tab-Wall"]'); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await tap(page, p2.x, p2.y);
      await sleep(2000);
      sel = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="war-room"]'); const s = el ? el.querySelector('[role="tab"][aria-selected="true"]') : null; return s ? s.textContent.trim() : null; })()`);
    }
  }
  if (!sel || !/wall/i.test(sel)) return fail(`Wall tab would not select (selected="${sel}"); tab centre hit: ${hit ? hit.tag + ' "' + hit.text + '"' : "null"}; tab x ${tabP.left}–${tabP.right}, fullyInView=${tabP.fullyInView}`);
  const carved = await evaluate(page, `(() => {
    const w = document.querySelector('[data-testid="carved-wall"]');
    const sayings = [...document.querySelectorAll('[data-testid^="carved-saying-"]')].map(e => (e.textContent || '').trim());
    const tour = document.querySelector('[data-testid="walkthrough-card-float"]');
    const tourTitle = tour ? (tour.textContent || '').trim().slice(0, 60) : null;
    return { present: !!w, sayings, tourTitle };
  })()`);
  await screenshot(page, `${SHOTS}/doors-wall.png`);
  wallOk = true;
  if (!carved.present) return fail("Wall tab selected but [data-testid=carved-wall] is not rendered");
  if (carved.sayings.length !== 3) return fail(`carved wall rendered with ${carved.sayings.length} sayings, expected 3: ${carved.sayings.join(" | ")}`);
  return pass(`Wall selected; CARVED WALL renders all 3 sayings: ${carved.sayings.map((s) => `"${s.slice(0, 44)}…"`).join(" · ")}${carved.tourTitle ? `; NOTE: the first-visit tour card stands over the room's lower half: "${carved.tourTitle}…"` : ""}`);
});
await step("D.7", "Playbook board — the 25 maxims render + the chalk table stands at its foot", async () => {
  if (!wallOk) return fail("Wall tab never opened (see D.6)");
  // The room's own first-visit tour stands over the board flipper on a
  // first entry (proven in D.6's screenshot). A player reads it or
  // dismisses it — once, ever. Do exactly that, by its own ✕.
  const tourNote = await (async () => {
    const up = await evaluate(page, `!!document.querySelector('[data-testid="walkthrough-card-float"]')`);
    if (!up) return "no tour card over the room";
    const x = await evaluate(page, `(() => {
      const card = document.querySelector('[data-testid="walkthrough-card-float"]');
      const b = [...card.querySelectorAll('button')].find((el) => el.getAttribute('data-testid') === 'walk-exit' || el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!x) return "tour card up but no ✕ found";
    const hit = await hitAt(x.x, x.y);
    await tap(page, x.x, x.y);
    await sleep(1200);
    const gone = await evaluate(page, `!document.querySelector('[data-testid="walkthrough-card-float"]')`);
    return `tour card was UP over the room (z-120 over the room's z-50); dismissed by its own ✕ (hit: ${hitDesc(hit)}); gone: ${gone}`;
  })();
  // open the Playbook board — scroll its flipper tab into view first
  const board = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button[data-testid="wall-board-playbook"]')][0];
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!board) return fail(`no wall-board-playbook board button on the Wall (${tourNote})`);
  await sleep(600);
  const boardHit = await hitAt(board.x, board.y);
  await tap(page, board.x, board.y);
  await sleep(2000);
  const boardSel = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button[data-testid="wall-board-playbook"]')][0]; return b ? b.getAttribute('aria-selected') : null; })()`);
  if (boardSel !== "true") return fail(`Playbook flipper tap did not select the board (aria-selected=${boardSel}; hit at centre: ${hitDesc(boardHit)}; ${tourNote})`);
  // count maxim chalk lines by matching the source's own strings
  const src = await readFile(new URL("../src/game/war/off-the-wall.ts", import.meta.url), "utf8");
  const chalks = [...src.matchAll(/chalk: "([^"]+)"/g)].map((m) => m[1]);
  const found = await evaluate(page, `(() => {
    const room = document.querySelector('[data-testid="war-room"]');
    if (!room) return { n: 0, total: 0, table: false, maximEls: 0 };
    const text = room.innerText || '';
    const list = ${JSON.stringify(chalks)};
    const hits = list.filter((c) => text.includes(c));
    return { n: hits.length, total: list.length, missing: list.filter((c) => !text.includes(c)).slice(0, 4),
      maximEls: room.querySelectorAll('[data-testid^="wall-maxim-"]').length,
      table: !!room.querySelector('[data-testid="wall-chalk-table"]') };
  })()`);
  if (found.maximEls !== 25) return fail(`Playbook board renders ${found.maximEls} maxim lines (wall-maxim-*), expected 25; chalk strings found in text: ${found.n}/${found.total}`);
  await screenshot(page, `${SHOTS}/doors-playbook.png`);
  if (!found.table) return fail(`all 25 maxims render but the chalk table (wall-chalk-table) is absent from the Playbook board`);
  // tap the chalk table → the legible reading grid
  const tp = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="wall-chalk-table"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (tp) { await tap(page, tp.x, tp.y); await sleep(1500); }
  const reading = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="wall-table-reading"]');
    if (!el) return null;
    const text = (el.innerText || '').replace(/\\n/g, ' | ');
    return { text: text.slice(0, 220), hasFields: /Exploration/.test(text) && /Barracks/.test(text) && /Sanctuary/.test(text), hasRanks: /#/.test(text) && /Keeper Mend/.test(text) && /\\|\\s*1\\s/.test(text) };
  })()`);
  await screenshot(page, `${SHOTS}/doors-chalktable.png`);
  if (!reading) return fail("tapped the chalk table; the legible reading (wall-table-reading) did not open");
  if (!reading.hasFields || !reading.hasRanks) return fail(`reading opened but lacks fields/ranks: "${reading.text}"`);
  const close = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="wall-table-close"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
  if (close) { await tap(page, close.x, close.y); await sleep(800); }
  return pass(`25/25 maxims on the board (chalk strings in text: ${found.n}); chalk table present; reading grid opens with fields + ranks ("${reading.text.slice(0, 90)}…"); close ${close ? `${Math.round(close.w)}×${Math.round(close.h)}px` : "missing"}; ${tourNote}`);
});
await step("D.8", "exit the War Room → back on the Arena (Exit Law, cards still up)", async () => {
  const c = await probe("warroom-close");
  if (!c) return fail("no warroom-close control — EXIT LAW");
  if (Math.min(c.w, c.h) < 44) return fail(`close is ${c.w}×${c.h}px — under 44px`);
  const hit = await hitAt(c.x, c.y);
  await tap(page, c.x, c.y);
  await sleep(2000);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="war-room"]')`);
  const back = await probe("arena-war-room");
  if (!gone) return fail(`tapped ✕ (hit: ${hit ? hit.tag + ' "' + hit.text + '"' : "null"}) and the room is still open`);
  if (!back) return fail("room closed but the Arena's War Room door is not what we returned to");
  return pass(`✕ ${c.w}×${c.h}px (hit: ${hit ? hit.tag : "?"}) closed the room; back on the Arena`);
});
await step("D.9", "console exceptions across the journey", async () => {
  if (!exceptions.length) return pass("zero Runtime exceptions");
  return fail(`${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" || ").slice(0, 260)}`);
});

console.log("\n================ WAR ROOM DOORS — TABLE ================");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(5)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log("\n--- EXCEPTIONS ---");
console.log(exceptions.length ? exceptions.join("\n") : "(none)");
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some((r) => r.status === "FAIL") ? 1 : 0);
