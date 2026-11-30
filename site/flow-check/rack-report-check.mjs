// TARGETED CHECK — THE RACK REPORT IN THE DAILY DEBRIEF (Nov 6 2026):
// the Appointed Keeper's daily rack readiness, rendered on the real
// Daily Debrief surface. Driven end to end at phone size (390x844,
// touch) on a fresh profile against a locally served build (the
// harness serves client AND server from this tree):
//
//   · found a colony; snooze the debrief offer if it stands;
//   · the Loadout page's Machines desk: the buggy's fitting body
//     stands inline there — CREW tab, seat a driver: he is her
//     Appointed Keeper. The rack is left EMPTY on purpose: the
//     deliberately short rack (no mechanics pack aboard) the report
//     must spell out;
//   · summon the debrief by its standing chip, Get debriefed, and
//     the review carries the keepers' card: station header, the
//     buggy MISSING with her NEED / HAVE / SHORT ledger line, and
//     the keeper named — every word the module's own daily read
//     (dailyRackReport) decided, nothing recomputed for display;
//   · the card checks off like any other message.
//
// THE ESTABLISHED-PLAYER FIXTURE: the debrief's BEGINNING RULE
// (owner, Nov 2 2026) keeps its window out of the door journey and
// the early flow until the door's guided battle act is complete —
// by design, a fresh founder in this harness never sees it. Step
// 0.5 therefore establishes the player the way the device itself
// records it: the tutorial progress blob (unbound-tutorial-
// progress, the store's own JSON) with the battle act's lessons
// done — the same class of device-layer fixture as debrief-check's
// aging of the activity stamp. The door journey itself is
// battle-door-check's road, and the gate's math is pinned in
// debrief.test.ts; neither is this probe's subject.
//
// WHAT THIS PROBE DOES NOT DRIVE: the ask/draw days (they need
// watched day-rolls on a live server clock — pinned against
// scripted days in game/debrief.test.ts) and the ship (no shipyard
// ship on a fresh colony — her line is pinned too).
// Screenshots land in the goal's rack-report evidence folder.
// Run: cd site && bun flow-check/rack-report-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/rack-report-drive-2026-11-06/";
const PORT = Number(process.env.FLOW_PORT || 4531);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-rack-report";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/debrief-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 90), disabled: !!el.disabled,
    inView: r.top >= 0 && r.bottom <= ${H} && r.left >= 0 && r.right <= ${W} };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const hasTestId = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`);
async function waitForTestId(id, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await hasTestId(id).catch(() => false)) return true;
    await sleep(1000);
  }
  return false;
}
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

// ---------- boot (house pattern, copied from voice4-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[db] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[db] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[db] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[db] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const ACCOUNT = "FlowCrew" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(300);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "FlowCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// The founding leaves a FIRST VISIT tutorial card standing OVER the
// window (it renders above it — see shots/debrief-1-offer.png from the
// first run of this probe). The card is the game's own teacher and it
// dismisses by its ✕; until it is gone, taps aimed at the window land
// on the card. Clear it the way the voice probes do, BEFORE driving.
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

// The establishing reload wakes the door story: the prologue film
// owns the screen ("The prologue is playing") and every surface
// stands down behind it — the debrief included. A player leaves by
// its own doors; use the standing one.
const leavePrologue = async () => {
  const t = await bodyText().catch(() => "");
  if (!/prologue is playing/i.test(t)) return;
  // The film's standing door is SKIP INTRO (bottom-right of the
  // frame); "Skip to the Cradle" exists in the DOM text but is not
  // the visible control in the film's first state — aim at what
  // the frame shows, in that order.
  const skip = await findBtn(/SKIP INTRO/i).catch(() => null) || await findBtn(/Skip to the Cradle/i).catch(() => null);
  if (skip) { await tap(page, skip.x, skip.y); await sleep(2500); }
};

// After the film, the door story's last act presents: the Adjutant
// meet ("YOUR ADJUTANT — Vaskar"). It closes by its own ✕, like
// every card; until it is gone the story owns the screen and the
// debrief stands down (storyOpen).
const dismissMeet = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/YOUR ADJUTANT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => /YOUR ADJUTANT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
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

// The Adjutant appointment float ("ONE DUTY REMAINS") rises on
// the shell once the Cradle stands walked — at phone width it
// spans nearly the whole screen and eats taps meant for anything
// under it (it stood over the debrief's buttons in run after run).
// On control surfaces it folds to a pointer-events-none chip; on
// the shell it must be ANSWERED. Its ✕ is the standing deferral
// ("Appoint him later") — a real player answer, recorded as such.
const dismissAppointment = async () => {
  for (let i = 0; i < 3; i++) {
    if (!(await hasTestId("adjutant-appointment").catch(() => false))) break;
    if (!(await tapTestId("adjutant-appoint-later-x"))) break;
    await sleep(900);
  }
};

// The Loadout page raises its OWN first-visit card on arrival (the
// founding-page dismiss does not cover it), and a feedback banner
// stands at the top: clear both the way a player does — the card's
// own ✕, the banner's own Got it — before aiming at anything under
// them. (Run 1's frame showed the card parked over the page.)
const clearOverlays = async () => {
  await leavePrologue();
  await dismissMeet();
  await dismissAppointment();
  for (let i = 0; i < 8; i++) {
    const t = await bodyText().catch(() => "");
    if (/prologue is playing/i.test(t)) { await leavePrologue(); await sleep(600); continue; }
    if (/YOUR ADJUTANT/i.test(t)) { await dismissMeet(); await sleep(600); continue; }
    if (/ONE DUTY REMAINS/i.test(t)) { await dismissAppointment(); await sleep(600); continue; }
    if (/FIRST VISIT/i.test(t)) { await dismissCard(); await sleep(600); continue; }
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(600); continue; }
    break;
  }
};
// Tap by selector, scoped anywhere in the document: scroll into view
// first (the desk's bodies stand far down a long page), then tap the
// center. Returns false when the element is absent.
const tapScoped = async (sel) => {
  const pt = await evaluate(page, `(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!pt) return false;
  await sleep(350);
  await tap(page, pt.x, pt.y);
  return true;
};
const inScope = (scopeSel, expr) => evaluate(page, `(() => { const root = document.querySelector(${JSON.stringify(scopeSel)}); if (!root) return null; return (${expr}); })()`);

// ---------- Journey 0.5 — establish the player (the door's lessons behind him) ----------
await step("0.5", "seed the device tutorial record: the battle act stands complete; reload", async () => {
  const lessons = ["vectors", "tap-move", "entries", "cover", "targeting", "modes", "commitment", "free-rein"];
  await evaluate(page, `localStorage.setItem('unbound-tutorial-progress', ${JSON.stringify(JSON.stringify({ v: 1, acts: { battle: { status: "done", lessons } }, offerDismissed: false, coach: [], places: [] }))})`);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  if (!(await waitReady(120000))) return fail("page never re-rendered after the establishing reload");
  await sleep(4000);
  if (!(await inGame())) return fail("session did not restore to the in-game surface after reload");
  await leavePrologue();
  await dismissCard();
  await screenshot(page, `${SHOTS}/rack-0-established.png`);
  const t5 = await bodyText().catch(() => "");
  return pass(`established: battle act complete on this device, session restored — surface: "${t5.replace(/\n/g, " · ").slice(0, 180)}"`);
});

// ---------- Journey 1 — seat the keeper at the desk; the rack stays short ----------
await step("1.1", "snooze the offer if it stands, then the Loadout desk stands", async () => {
  await clearOverlays();
  if (await hasTestId("debrief-later")) { await tapTestId("debrief-later"); await sleep(1200); }
  const nav = await findBtn("Loadout", true).catch(() => null);
  if (!nav) return fail("no Loadout nav button on the in-game surface");
  await tap(page, nav.x, nav.y);
  await sleep(2500);
  await clearOverlays();
  if (!(await waitForTestId("vehicle-desk", 15000))) return fail("the Machines desk never stood on the Loadout page");
  if (!(await tapScoped('[data-testid="vehicle-desk"]'))) return fail("could not scroll the desk into view");
  await sleep(600);
  await screenshot(page, `${SHOTS}/rack-1-desk.png`);
  return pass("desk standing on the Loadout page, overlays cleared");
});

let keeperName = "";
await step("1.2", "the desk's buggy body: CREW tab -> seat a driver (her keeper); rack left empty", async () => {
  const BODY = '[data-testid="vehicle-fit-buggy"]';
  if (!(await tapScoped(`${BODY} [data-testid="vehicle-tab-crew"]`))) return fail("no CREW tab on the desk's buggy body");
  // The body re-renders as state refreshes land; poll for the seat
  // door (or an already-seated read) instead of one fixed read.
  let seat = null;
  let seatedText = "";
  for (let i = 0; i < 12 && !seat; i++) {
    seat = await inScope(BODY, `(() => {
      const b = root.querySelector('[data-testid^="vehicle-seat-"]');
      return b ? b.getAttribute('data-testid') : null;
    })()`).catch(() => null);
    if (seat) break;
    seatedText = (await inScope(BODY, `root.querySelector('[data-testid="vehicle-seated"]')?.innerText || ''`).catch(() => "")) || "";
    if (seatedText && !/Nobody/i.test(seatedText)) break;
    if (i % 3 === 2) await tapScoped(`${BODY} [data-testid="vehicle-tab-crew"]`).catch(() => {});
    await sleep(1000);
  }
  if (!seat && !seatedText) {
    const dump = (await inScope(BODY, `root.innerText`).catch(() => "") || "").replace(/\n/g, " · ").slice(0, 260);
    await screenshot(page, `${SHOTS}/rack-1_2-crew.png`).catch(() => {});
    return fail(`no seat button in the buggy crew section — the body reads: "${dump}"`);
  }
  if (seat) {
    if (!(await tapScoped(`${BODY} [data-testid="${seat}"]`))) return fail(`could not tap ${seat}`);
    await sleep(2500); // the fit posts server-side; the body re-renders seated
    seatedText = (await inScope(BODY, `root.querySelector('[data-testid="vehicle-seated"]')?.innerText || ''`).catch(() => "")) || "";
  }
  if (!seatedText || /Nobody/i.test(seatedText)) return fail("nobody reads seated after the tap");
  keeperName = seatedText.split("\n")[0].trim();
  await screenshot(page, `${SHOTS}/rack-2-seated.png`);
  return pass(`seated via ${seat ?? "(already)"} — the body reads "${keeperName}"`);
});

await step("1.3", "the buggy's KEEPER tab reads the short rack in the desk's own words", async () => {
  const BODY = '[data-testid="vehicle-fit-buggy"]';
  if (!(await tapScoped(`${BODY} [data-testid="vehicle-tab-keeper"]`))) return fail("no KEEPER tab on the desk's buggy body");
  await sleep(1500);
  const text = await inScope(BODY, `root.innerText || ''`);
  if (!text) return fail("the buggy body vanished");
  if (!/MISSING/.test(text)) return fail(`the desk does not read the rack MISSING: "${text.slice(0, 200)}"`);
  if (!/Mechanics pack aboard/.test(text)) return fail(`the desk's short line is unnamed: "${text.slice(0, 240)}"`);
  if (keeperName && !text.includes(keeperName)) return fail(`the keeper's name is not on his charge (want "${keeperName}"): "${text.slice(0, 240)}"`);
  await screenshot(page, `${SHOTS}/rack-2b-keeper.png`);
  return pass(`desk keeper tab: "${text.replace(/\n/g, " · ").slice(0, 200)}"`);
});

// ---------- Journey 2 — the debrief carries the keepers' card ----------
await step("2.1", "summon the debrief and take the review", async () => {
  // The debrief's home ground is the shell's default surface (the
  // standing door waits out control-owning surfaces, and the desk
  // is one). A fresh load lands there with the session restored —
  // the same reload debrief-check's dismissal leg rides.
  await page.send("Page.navigate", { url: `${BASE}/play` });
  if (!(await waitReady(120000))) return fail("page never re-rendered on the way back to the debrief");
  await sleep(3000);
  await clearOverlays();
  const alive = async () => { try { await evaluate(page, `1+1`); return true; } catch { return false; } };
  // Take the review: the standing offer's own button, or the chip
  // (a taken debrief re-presents through it straight to the review).
  // Polls are patient, and if the page session itself dies (this
  // box runs hot; a renderer can go dark without a JS exception), a
  // fresh page restores the same session from the device record and
  // the server-side debrief record — the take is not lost.
  const takeReview = async () => {
    if (await hasTestId("debrief-get").catch(() => false)) return tapTestId("debrief-get");
    if (!(await waitForTestId("debrief-door", 30000))) return false;
    if (!(await tapTestId("debrief-door"))) return false;
    if (await waitForTestId("debrief-get", 12000)) return tapTestId("debrief-get");
    return hasTestId("debrief-msg-oracle").catch(() => false); // the chip may open the review directly
  };
  if (!(await takeReview())) return fail("neither the standing offer nor the chip would take the debrief");
  let opened = await waitForTestId("debrief-msg-oracle", 20000).catch(() => false);
  if (!opened && !(await alive())) {
    console.log("[2.1] page session dark after the take — recovering on a fresh page");
    page = await attachPage(browser, "about:blank");
    await page.send("Network.enable").catch(() => {});
    await emulate(page, { width: W, height: H, dpr: 2 }).catch(() => {});
    await page.send("Page.navigate", { url: `${BASE}/play` });
    if (await waitReady(120000)) {
      await sleep(3000);
      await clearOverlays();
      if (!(await hasTestId("debrief-msg-oracle").catch(() => false))) await takeReview().catch(() => false);
      opened = await waitForTestId("debrief-msg-oracle", 20000).catch(() => false);
    }
  }
  if (!opened) {
    const head = (await bodyText().catch(() => "")).replace(/\n/g, " · ").slice(0, 200);
    await screenshot(page, `${SHOTS}/rack-2_1-state.png`).catch(() => {});
    return fail(`the review never opened (no Oracle message) — surface: "${head}"`);
  }
  return pass("review open");
});

await step("2.2", "the rack card: keepers' station, the buggy MISSING, her ledger spelled out, keeper named", async () => {
  const card = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="debrief-msg-racks"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    return { text: el.innerText || '' };
  })()`);
  if (!card) return fail("no rack card in the review — the section never rendered");
  await sleep(600);
  const t = card.text;
  if (!/The Keepers/.test(t)) return fail(`the keepers' station header is missing: "${t.slice(0, 160)}"`);
  if (!/Doom Buggy/.test(t) || !/MISSING/.test(t)) return fail(`the buggy does not read MISSING: "${t.slice(0, 200)}"`);
  if (!/Mechanics pack aboard/.test(t)) return fail(`the short requirement is unnamed: "${t.slice(0, 240)}"`);
  if (!/NEED 1/.test(t) || !/HAVE 0/.test(t) || !/SHORT 1/.test(t)) return fail(`the NEED / HAVE / SHORT ledger is not spelled out: "${t.slice(0, 240)}"`);
  if (keeperName && !t.includes(keeperName)) return fail(`the keeper is not named on his own card (want "${keeperName}"): "${t.slice(0, 240)}"`);
  await screenshot(page, `${SHOTS}/rack-3-card.png`);
  return pass(`card reads: "${t.replace(/\n/g, " · ").slice(0, 220)}"`);
});

await step("2.3", "the rack card checks off like any other message", async () => {
  if (!(await tapTestId("debrief-check-racks"))) return fail("no check button on the rack card");
  await sleep(2500);
  const pressed = await evaluate(page, `document.querySelector('[data-testid="debrief-check-racks"]')?.getAttribute('aria-pressed')`);
  if (pressed !== "true") return fail("the rack check-off did not land server-side");
  return pass("rack card checked off, persisted");
});

console.log(`\n[db] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[db] ${results.length - fails}/${results.length} PASS`);
process.exit(fails ? 1 : 0);
