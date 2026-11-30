// TARGETED CHECK — THE DAILY DEBRIEF (owner 2026-10-22): the window,
// its three doors, the review, the snooze, and the dismissal. Driven
// end to end at phone size (390×844, touch) on a fresh profile
// against a locally served build (the harness serves client AND
// server from this tree, so the debrief record rolls for real):
//
//   · first arrival in a new day → the offer window stands, with
//     "Get debriefed" / "Later" / "No debrief — I'll walk the halls
//     myself", every button at the 44px floor and in view;
//   · Get debriefed → the review: her checkup (the Draconian world's
//     Oracle is Cinder) — closing with HER HALL READOUT (owner
//     2026-10-22): the readout opener and the quiet-Hall line render
//     inside her message, because the Hall's founding record (the
//     Book, the ladder) stands empty BY CONSTRUCTION until the
//     competitions engine exists — that honest depth is asserted;
//     the board-leader lines ride the harness's own local board read
//     and are NOT asserted either way — and the logistics front
//     report renders from live state; a fresh colony has NO heroes,
//     so NO field message appears — the honest absence, asserted,
//     not papered over;
//   · a check-off lands server-side: close the review, summon it
//     back by the standing chip, and the check is still checked;
//   · closing the review is a Later: during active play (real taps)
//     the window does not nag; it re-offers only once the activity
//     stamp is 30+ idle minutes old — the probe ages the stamp in
//     localStorage (the stamp IS the inactivity record the store
//     reads; the threshold math itself is pinned in debrief.test.ts)
//     and touches nothing while it waits;
//   · "No debrief" dismisses for the day: window gone, chip gone —
//     and still gone after a full reload (the dismissal persisted).
//
// WHAT THIS PROBE DOES NOT DRIVE, AND WHY: posted-Escort check-in
// messages and Respond (needs an EARNED hero — the Draconian test
// world's hero wave is unpublished and heroes are earned, never
// seeded), the overnight logistics delta (needs a watched
// yesterday), and the readout's played-season lines (a Book winner,
// a ladder leader, a hero granted in the night — the founding
// record is empty and heroes are earned, so none can exist for a
// fresh account). Those paths are pinned by game/debrief.test.ts
// against scripted state. Screenshots in shots/.
// Run: cd site && bun flow-check/debrief-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4521);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile";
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

// ---------- Journey 1 — first arrival: the offer window ----------
await step("1.1", "the offer window rises on first arrival — three doors, all at the 44px floor", async () => {
  await dismissCard();
  for (let i = 0; i < 5; i++) {
    if (await hasTestId("debrief-window")) break;
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y);
    await sleep(900);
  }
  if (!(await waitForTestId("debrief-window", 30000))) return fail("debrief window never rose on first arrival");
  const get = await byTestId("debrief-get");
  const later = await byTestId("debrief-later");
  const none = await byTestId("debrief-none");
  if (!get || !later || !none) return fail(`a door is missing: get=${!!get} later=${!!later} none=${!!none}`);
  for (const [name, b] of [["get", get], ["later", later], ["none", none]]) {
    if (b.h < 44) return fail(`"${name}" button under the 44px floor (h=${Math.round(b.h)})`);
  }
  if (!/walk the halls/i.test(none.text)) return fail(`the micromanager door lost the owner's words: "${none.text}"`);
  await screenshot(page, `${SHOTS}/debrief-1-offer.png`);
  return pass(`offer up — "${get.text}" / "${later.text}" / "${none.text}"`);
});

await step("1.2", "Get debriefed → her checkup + the front report; no field message without a posted hero", async () => {
  if (!(await tapTestId("debrief-get"))) return fail("could not tap Get debriefed");
  await sleep(2500);
  const oracle = await byTestId("debrief-msg-oracle");
  if (!oracle) return fail("no Oracle message in the review");
  // Full text via a direct read — byTestId truncates at 90 chars and
  // her shield word stands at the end of the checkup.
  const oracleText = await evaluate(page, `document.querySelector('[data-testid="debrief-msg-oracle"]')?.innerText || ''`);
  if (!/Cinder/.test(oracleText)) return fail(`the checkup does not speak in the world Oracle's name: "${oracleText}"`);
  if (!/shield/i.test(oracleText)) return fail(`her shield word is missing: "${oracleText}"`);
  // HER HALL READOUT — inside her message, at its honest depth: the
  // opener, then the quiet-Hall line (the Book and the ladder stand
  // empty until the competitions engine writes into them).
  if (!/reads the Hall/.test(oracleText)) return fail(`her Hall readout never opens: "${oracleText}"`);
  if (!/The Hall is quiet/.test(oracleText)) return fail(`the quiet-Hall line is missing: "${oracleText}"`);
  const logi = await byTestId("debrief-msg-logistics");
  if (!logi) return fail("no logistics message in the review");
  if (!/The front:/.test(logi.text)) return fail(`the standing line is missing: "${logi.text}"`);
  if (await hasTestId("debrief-msg-helm")) return fail("a helm message appeared with nobody posted — a placeholder was invented");
  if (await hasTestId("debrief-msg-exploration")) return fail("an exploration message appeared with nobody posted — a placeholder was invented");
  await screenshot(page, `${SHOTS}/debrief-2-review.png`);
  return pass(`checkup: "${oracle.text.slice(0, 110)}…" · front: "${logi.text.slice(0, 80)}…"`);
});

// ---------- Journey 2 — the check mark persists ----------
await step("2.1", "check off her message; close; summon by the chip — the check is still checked", async () => {
  if (!(await tapTestId("debrief-check-oracle"))) return fail("no check button on the Oracle message");
  await sleep(2500); // the server round-trip lands the new state
  const pressed = () => evaluate(page, `document.querySelector('[data-testid="debrief-check-oracle"]')?.getAttribute('aria-pressed')`);
  if ((await pressed()) !== "true") return fail("the check did not land (aria-pressed not true after the round-trip)");
  if (!(await tapTestId("debrief-close"))) return fail("no close on the window (Exit Law)");
  await sleep(1200);
  if (await hasTestId("debrief-window")) return fail("window still standing after close");
  if (!(await waitForTestId("debrief-door", 8000))) return fail("the standing chip did not appear for the incomplete debrief");
  if (!(await tapTestId("debrief-door"))) return fail("could not tap the chip");
  await sleep(1500);
  if (!(await hasTestId("debrief-msg-oracle"))) return fail("the chip did not re-summon the review");
  if ((await pressed()) !== "true") return fail("the check-off did not persist across close + re-summon");
  return pass("check-off persisted through close and re-summon");
});

// ---------- Journey 3 — Later: no nag at work, return in the quiet ----------
await step("3.1", "close the review (a Later); active play is not nagged", async () => {
  if (!(await tapTestId("debrief-close"))) return fail("no close on the review");
  await sleep(1200);
  if (await hasTestId("debrief-window")) return fail("window still standing after close");
  // Real activity: work the nav for a few seconds.
  const wp = await findBtn("World", true);
  if (wp) { await tap(page, wp.x, wp.y); await sleep(2000); }
  const home = await findBtn("Colony", true).catch(() => null);
  if (home) { await tap(page, home.x, home.y); await sleep(2000); }
  if (await hasTestId("debrief-window")) return fail("the window nagged during active play");
  return pass("hidden through active play");
});

await step("3.2", "30 idle minutes later the window re-offers itself", async () => {
  // Age the activity stamp — the stamp IS the record the store reads;
  // from here the probe touches nothing and simply waits out a tick.
  await evaluate(page, `localStorage.setItem('deepspace_last_activity', String(Date.now() - 31 * 60 * 1000))`);
  if (!(await waitForTestId("debrief-window", 30000))) return fail("the window never re-offered after the idle threshold");
  const get = await byTestId("debrief-get");
  if (!get) return fail("the re-offer is not the offer phase");
  return pass("re-offered in the quiet, offer phase standing");
});

// ---------- Journey 4 — No debrief: gone for the day, and it stays gone ----------
await step("4.1", "'No debrief' dismisses for the day — even across a reload", async () => {
  // 3.1's World visit raised the Globe's own FIRST VISIT card over
  // the window (shots/debrief-fail-4_1.png from the second run) —
  // clear the teacher before aiming at the door, same as Journey 1.
  await dismissCard();
  if (!(await tapTestId("debrief-none"))) return fail("could not tap the No debrief door");
  await sleep(2000);
  if (await hasTestId("debrief-window")) {
    const diag = await evaluate(page, `(() => {
      const w = document.querySelector('[data-testid="debrief-window"]');
      const top = w ? document.elementFromPoint(${W / 2}, ${H / 2}) : null;
      return { phase: w ? (document.querySelector('[data-testid="debrief-get"]') ? 'offer' : 'review') : 'none',
        topTag: top ? (top.getAttribute('data-testid') || top.tagName) : null };
    })()`);
    await screenshot(page, `${SHOTS}/debrief-fail-4_1.png`);
    return fail(`window still standing after No debrief — phase=${diag.phase} topAtCenter=${diag.topTag}`);
  }
  if (await hasTestId("debrief-door")) return fail("the chip still stands after dismissal — the day is not dismissed");
  await page.send("Page.navigate", { url: `${BASE}/play` });
  if (!(await waitReady(120000))) return fail("page never re-rendered after reload");
  await sleep(6000);
  if (!(await inGame())) return fail("session did not restore to the in-game surface after reload");
  if (await hasTestId("debrief-window")) return fail("the window rose again after reload — dismissal did not persist");
  if (await hasTestId("debrief-door")) return fail("the chip rose again after reload — dismissal did not persist");
  return pass("dismissed for the day, server-persisted across a reload");
});

console.log(`\n[db] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[db] ${results.length - fails}/${results.length} PASS`);
process.exit(fails ? 1 : 0);
