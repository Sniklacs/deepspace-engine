// FINISHER DRIVE — LEG (c): THE OVERLAP CASE (Nov 8 2026)
// Store diagnostic defect 3, driven live for the first time: an
// ESTABLISHED player (guided-battle act complete → the Debrief is
// unlocked) with a Debrief OWED today (fresh record: day matches,
// untaken, unsnoozed, undismissed) walks into a room whose First Visit
// has never been met (the Lab). Exactly one presenter may stand at any
// moment; when the first clears, the other presents. The arbiter's
// build is first-come-stands — the drive does not presume which one
// wins the race, only that they never stack and both arrive.
// Staging is honest and declared: a real founder really exits the
// guided battle by its close control; the save is then hand-loaded
// so the record's dayKey reads YESTERDAY, and the game's own
// rollDebriefDay mints a fresh owed record for today on the next
// load. Two further stagings were found necessary by driving (see
// Phase 3): the idle stamp (the judge's owner-set 30-min inactivity
// rule) and the battle act's lesson record (closing the battle does
// NOT complete the act — the judge dump proved acts:{}; the act is
// its ten lessons). No game code is touched.
// Same crew loopback as overlay-queue-drive.mjs (127.0.0.61 · 4781 ·
// CDP 9761); the boot asserts /api/health serverBuild == HEAD.
// Run AFTER overlay-queue-drive.mjs (FLOW_SKIP_BUILD=1 keeps it fast):
//   cd site && FLOW_SKIP_BUILD=1 FLOW_CDP_PORT=9761 FLOW_BIND_IP=127.0.0.61 NO_PROXY=127.0.0.1,127.0.0.61,localhost bun flow-check/overlay-queue-drive-c.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile, readdir, stat } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/overlay-queue-2026-11-08";
const PORT = Number(process.env.FLOW_PORT || 4781);
const BIND = process.env.FLOW_BIND_IP || "127.0.0.61";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-overlayq-c";
const W = 412, H = 915;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled, display: el.style.display };
})()`);
const hasTestId = async (id) => !!(await byTestId(id).catch(() => null));
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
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
const overlays = () => evaluate(page, `(() => {
  const q = (id) => document.querySelector('[data-testid="' + id + '"]');
  const walk = q('walkthrough-card');
  return {
    debriefWindow: !!q('debrief-window'),
    debriefDoor: !!q('debrief-door'),
    walkCard: walk ? (walk.getAttribute('data-walk-place') + '#' + walk.getAttribute('data-walk-card')) : null,
    walkDocked: walk ? walk.getAttribute('data-walk-docked') : null,
  };
})()`);
const censusLog = [];
async function census(label) {
  const o = await overlays().catch(() => ({}));
  censusLog.push({ label, ...o });
  console.log(`[overlayq-c] census ${label}: ${JSON.stringify(o)}`);
  return o;
}

// ---------- save staging ----------
const SAVES_DIR = `${SITE_DIR}data/saves`;
let saveFile = null;
async function findSave() {
  const files = (await readdir(SAVES_DIR)).filter((f) => f.endsWith(".json"));
  let best = null, bestT = 0;
  for (const f of files) {
    const s = await stat(`${SAVES_DIR}/${f}`);
    if (s.mtimeMs > bestT) { bestT = s.mtimeMs; best = `${SAVES_DIR}/${f}`; }
  }
  saveFile = best;
  return saveFile;
}
async function readGame() {
  const raw = JSON.parse(await readFile(saveFile, "utf8"));
  const gid = raw.activeGameId;
  return { raw, gid, game: raw.games[gid] };
}

// ---------- boot (same loopback + the build assertion) ----------
const HEAD = execFileSync("git", ["rev-parse", "HEAD"], { cwd: SITE_DIR, encoding: "utf8" }).trim();
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await sleep(1000);
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[overlayq-c] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[overlayq-c] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[overlayq-c] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, BIND);
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[overlayq-c] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[overlayq-c] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
if (!shellHealth || !HEAD.startsWith(String(shellHealth.serverBuild))) {
  console.error(`[overlayq-c] ABORT: /api/health serverBuild=${shellHealth?.serverBuild} != tree HEAD ${HEAD} — refusing to drive the wrong build`);
  serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(4);
}
console.log(`[overlayq-c] build assertion OK: serverBuild == HEAD ${HEAD.slice(0, 12)}`);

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

// ---------- Phase 0.5 — stage the door BEFORE the game ever boots --
// (judge-dump finding, runs 3-5): the Debrief judge requires
// debriefUnlocked() = the battle act's ten lessons recorded in the
// device record. Closing the guided battle does not record them, and
// staging the record while a game page is alive in the session gets
// clobbered by that page's store write-back / unload flush (run 5's
// post-run dump showed acts:{} again). Staged HERE — from the static
// manifest document, before the first /play boot — the store's first
// rehydration reads it and every later write-back preserves it (the
// isolation dump proved the record survives boot + idle untouched).
await page.send("Page.navigate", { url: `${BASE}/manifest.webmanifest` });
await sleep(2000);
const doorStaged = await evaluate(page, `(() => {
  const KEY = 'unbound-tutorial-progress';
  let p = { v: 1, acts: {}, offerDismissed: false, coach: [], places: [] };
  try { const raw = window.localStorage.getItem(KEY); if (raw) p = { ...p, ...JSON.parse(raw) }; } catch {}
  p.acts = { ...(p.acts || {}), battle: { status: 'complete', lessons: ['vectors','tap-move','entries','cover','targeting','modes','commitment','free-rein','the-clock','the-wide-picture'] } };
  try { window.localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
  return window.localStorage.getItem(KEY);
})()`).catch(() => null);
if (!doorStaged || !doorStaged.includes('"battle"')) { console.error("[overlayq-c] door staging failed at Phase 0.5"); process.exit(5); }
console.log("[overlayq-c] door staged at Phase 0.5 (battle act lessons complete in the device record)");

// ---------- Phase 1 — a real founder; the battle is exited ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "OvlC" + String(Date.now()).slice(-6);
await step("C0", "found; exit the guided battle by close (the debrief record exists in the save)", async () => {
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "OverlayQueueC Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  // exit the guided battle by its close control — the act completes
  for (let i = 0; i < 8; i++) {
    const close = await byTestId("battle-scene-close").catch(() => null);
    if (!close) break;
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(600); }
    await tap(page, close.x, close.y);
    await sleep(1500);
  }
  for (let i = 0; i < 4; i++) {
    const meet = await byTestId("adjutant-meet").catch(() => null);
    if (!meet) break;
    await tapTestId("adjutant-meet-next").catch(() => false);
    await sleep(700);
    await tapTestId("adjutant-meet-done").catch(() => false);
    await sleep(1000);
  }
  await tapTestId("nav-colony").catch(() => false);
  await sleep(2500);
  await findSave();
  if (!saveFile) return fail("no save file appeared for the new account");
  const { game } = await readGame();
  return pass(`account ${ACCOUNT}; save ${saveFile.split("/").pop()}; debrief record in save: ${JSON.stringify(game.debrief ? { dayKey: game.debrief.dayKey, dismissed: game.debrief.dismissed, takenAt: game.debrief.takenAt, snoozedAt: game.debrief.snoozedAt } : null)}`);
});

// ---------- Phase 2 — hand-load yesterday; the game rolls a fresh day ----------
await step("C1", "stage: the save's debrief dayKey reads yesterday", async () => {
  // politely park the client so the file write is the last word
  await page.send("Page.navigate", { url: "about:blank" }).catch(() => {});
  await sleep(2500);
  const { raw, gid, game } = await readGame();
  if (!game.debrief) return fail("the save carries no debrief record to age");
  const y = new Date(Date.now() - 86400000);
  const yKey = `${y.getUTCFullYear()}-${String(y.getUTCMonth() + 1).padStart(2, "0")}-${String(y.getUTCDate()).padStart(2, "0")}`;
  game.debrief.dayKey = yKey;
  game.debrief.dismissed = false;
  game.debrief.takenAt = null;
  game.debrief.snoozedAt = null;
  game.debrief.checked = [];
  raw.games[gid] = game;
  await writeFile(saveFile, JSON.stringify(raw));
  const back = await readGame();
  if (back.game.debrief.dayKey !== yKey) return fail("the staged dayKey did not persist to the save");
  return pass(`dayKey staged to ${yKey} (yesterday, UTC); dismissed/taken/snoozed cleared — the game's own roll mints today's owed record on load`);
});

// ---------- Phase 3 — walk into the unmet room ----------
await step("C", "(c) the overlap: exactly one stands at a time; after it clears, the other presents", async () => {
  // VERIFY THE DOOR SURVIVED (staged at Phase 0.5, before any game
  // boot in this session): the device record must still carry the
  // battle act's lessons, or debriefUnlocked() is false and the
  // judge can never offer — fail loud with that exact reason.
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(120000);
  await sleep(3000);
  const liveProgress = await evaluate(page, `(() => { try { return window.localStorage.getItem('unbound-tutorial-progress'); } catch { return null; } })()`).catch(() => null);
  if (!liveProgress || !liveProgress.includes('"battle"')) return fail(`the staged battle act did not survive to Phase 3; live record=${String(liveProgress).slice(0, 200)}`);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(120000);
  await sleep(6000); // let the roll + the judges settle on the Cradle
  const o0 = await census("C-before-lab");
  // INTO the unmet room
  if (!(await tapTestId("nav-lab"))) return fail("no nav-lab door");
  // STAGE THE IDLE CLOCK (found in run 2 of this drive): the offer
  // judge ALSO requires 30 min of inactivity (debrief-store.ts —
  // OWNER-SET, the "Later" snooze rule; the stamp is localStorage
  // deepspace_last_activity and app-closed time counts). An actively
  // tapping drive can never be offered the Debrief. The overlap
  // question needs the Debrief ELIGIBLE while walks stand, so stage
  // the stamp 31 min back and re-stage after every tap (taps honestly
  // re-stamp activity). The idle rule itself is unit-proven in
  // debrief.test.ts; it is not what this leg judges.
  const stageIdle = () => evaluate(page, `(() => { try { window.localStorage.setItem('deepspace_last_activity', String(Date.now() - 31 * 60000)); } catch {} return true; })()`).catch(() => false);
  await stageIdle();
  const samples = [];
  const debriefUp = (s) => !!(s.debriefWindow || s.debriefDoor);
  let bothAtOnce = false;
  // CLEAR-THE-QUEUE LOOP (rewritten after run 1 of this drive): a fresh
  // profile carries a first-visit walk PER PLACE — the Cradle walk was
  // already standing before the Lab was entered and held the floor
  // across the tab switch; exiting it let the Lab's own walk stand.
  // That is the queue working, not consumed-ness breaking. So: exit
  // each DISTINCT walk place that stands (a re-stand of the SAME place
  // after its own exit is the true failure), until the Debrief — the
  // waiter behind every walk — presents. Invariant throughout: never
  // both presenters at once.
  const cleared = [];
  let debriefStood = false;
  for (let round = 0; round < 40 && !debriefStood; round++) {
    await sleep(1000);
    const s = await census(`C-q-${round}`);
    samples.push(s);
    if (debriefUp(s) && s.walkCard) { bothAtOnce = true; break; }
    if (debriefUp(s)) { debriefStood = true; break; }
    if (s.walkCard) {
      const place = s.walkCard;
      if (cleared.includes(place)) return { status: "FAIL", note: `walk ${place} RE-STOOD after its own walk-exit (consumed-ness broken); cleared=${JSON.stringify(cleared)}`, value: null };
      if (!(await tapTestId("walk-exit"))) return fail(`the standing walk ${place} has no walk-exit`);
      cleared.push(place);
      await stageIdle(); // the tap re-stamped activity; keep the Debrief eligible
      await sleep(500);
    }
  }
  await screenshot(page, `${SHOTS}/c-first-stands.png`);
  if (bothAtOnce) return { status: "FAIL", note: `BOTH presenters stood at once; samples=${JSON.stringify(samples)}`, value: null };
  if (!debriefStood) return { status: "FAIL", note: `the Debrief never presented behind the walk queue; cleared walks=${JSON.stringify(cleared)}; pre-lab census=${JSON.stringify(o0)}; samples=${JSON.stringify(samples)}`, value: null };
  const firstSeen = cleared.length ? `walk queue (${cleared.join(" → ")})` : "debrief";
  // the Debrief stands: clear it by its snooze door; nothing may re-stand.
  // If it stands as the DOOR (debrief-door, DebriefWindow.tsx:354), tap
  // the door to open the window that carries debrief-later (:442).
  const preClear = await census("C-pre-clear");
  if (preClear.debriefDoor && !preClear.debriefWindow) { await tapTestId("debrief-door"); await sleep(1200); }
  if (!(await tapTestId("debrief-later"))) return fail("the standing debrief has no debrief-later");
  await sleep(500);
  for (let i = 0; i < 6; i++) {
    await sleep(1000);
    const s = await census(`C-after-debrief-${i}`);
    samples.push(s);
    if (debriefUp(s)) return { status: "FAIL", note: `the debrief re-stood inside its snooze; sample=${JSON.stringify(s)}`, value: null };
    if (s.walkCard) return { status: "FAIL", note: `a walk (${s.walkCard}) stood after the debrief cleared — queue not exhausted; cleared=${JSON.stringify(cleared)}`, value: null };
  }
  await screenshot(page, `${SHOTS}/c-second-stands.png`);
  return pass(`first to stand: ${firstSeen}; the DEBRIEF waited behind ${cleared.length} walk(s) and presented when the floor cleared — held, not consumed; never both at once across ${samples.length} samples; after debrief-later, nothing re-stood in 6s`);
});

await writeFile(`${SHOTS}/census-drive-c.json`, JSON.stringify(censusLog, null, 2)).catch(() => {});
console.log(`\n[overlayq-c] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  JS: ${e}`);
const fails = results.filter((r) => r.status !== "PASS");
console.log(`[overlayq-c] ${results.length - fails.length}/${results.length} legs PASS`);
process.exit(0);
