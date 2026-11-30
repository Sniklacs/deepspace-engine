// ============================================================================
// THE ADJUTANT DRIVE — the stranger journey for the Adjutant build (owner
// directive, Nov 1 2026): a FRESH profile at 390×844 walks the door and
// meets him at every beat, in order:
//   claim → guided battle (his comms face + his lesson-card voice)
//   → exit the scene → THE MEET (face + name, two beats, his own screen)
//   → signup → founding (he is posted: the grant) → Cradle walkthrough
//   (his face on the cards) → THE APPOINTMENT (the real assign write)
//   → Heroes Hall proof (his portrait + "Holding the Helm").
// The prologue is NOT in this tree (branch prologue-door lands first in
// the merge order); the meet's slot is asserted where the merged order
// puts it — immediately before the account — per the seam comment in
// DoorBattle.tsx. 0 page exceptions is a hard requirement.
//
// Run: cd site && bun flow-check/adjutant-drive.mjs
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4723";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9559";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-adjutant/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-adjutant";
const W = 390, H = 844;

const exceptions = [];
const results = [];
let page = null;
let tapCount = 0;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[adjutant] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const T = async (x, y) => {
  tapCount += 1;
  // A starved renderer (this VM runs several crews' Chromes at once)
  // can eat a tap past the CDP timeout; a player taps again — so do we.
  try { await libTap(page, x, y); }
  catch { await sleep(1500); await libTap(page, x, y); }
};
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 200) };
})()`);
const hitScrolled = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
const tapTestId = async (id) => { const el = await hitScrolled(id); if (!el || el.covered) return false; await T(el.x, el.y); return true; };
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
const languageGateUp = () => evaluate(page, `(() => {
  const t = document.body.innerText || '';
  if (!/Choose your language/i.test(t)) return false;
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue');
  if (!b) return false;
  const r = b.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return !!(top && (top === b || b.contains(top)));
})()`).catch(() => false);
const battleProbe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`);
const hasBottomNav = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[adjutant] waitFor TIMEOUT: ${label}`);
  return null;
}

// ---------- boot (house pattern: build + serve dist + TLS front) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[adjutant] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[adjutant] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[adjutant] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 1 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[adjutant] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- LEG 0: landing → claim → the door battle ----------
await page.send("Page.navigate", { url: `${BASE}/` });
for (let i = 0; i < 40; i++) {
  if (await languageGateUp()) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(500); }
    const cont = await findBtn("Continue", true);
    if (cont) { await T(cont.x, cont.y); }
    await sleep(1800);
    break;
  }
  const t = await bodyText().catch(() => "");
  if (/TAP TO ENTER/i.test(t) && t.length > 40) break;
  await sleep(700);
}
await waitFor(async () => /TAP TO ENTER/i.test(await bodyText().catch(() => "")) || null, 45000, "landing collage");
let entered = false;
for (let attempt = 1; attempt <= 4 && !entered; attempt++) {
  const enter = await findBtn(/tap to enter/i) || await findBtn(/enter/i);
  if (enter) await T(enter.x, enter.y); else await T(W / 2, H / 2);
  const waitT0 = Date.now();
  while (Date.now() - waitT0 < 6000 && !entered) {
    const sk = await findBtn(/Skip intro/i).catch(() => null);
    const pts = await planetPoints().catch(() => null);
    if (sk || (pts && pts.length)) entered = true;
    else await sleep(500);
  }
}
check("landing-entered", entered);
let skipped = false;
const introT0 = Date.now();
while (Date.now() - introT0 < 90000) {
  const pts = await planetPoints().catch(() => null);
  if (pts && pts.length) break;
  if (!skipped) {
    const sk = await findBtn(/Skip intro/i).catch(() => null);
    if (sk) { await T(sk.x, sk.y); skipped = true; }
  }
  await sleep(600);
}
const stablePick = async () => {
  let prev = null;
  for (let i = 0; i < 20; i++) {
    const pts = await planetPoints().catch(() => null);
    const cur = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
    // 6px tolerance (the door drive's 3px assumes a quiet box; a shared
    // VM's starved renderer makes planets crawl in bigger steps).
    if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 6) return cur;
    if (cur) prev = cur;
    await sleep(600);
  }
  return prev;
};
const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
let picked = false;
for (let attempt = 0; attempt < 10 && !picked; attempt++) {
  // First attempts use the stability-gated point (the door drive's
  // method); if the sheet never opens, CHASE: tap the planet at its
  // freshly-read point, the way a frustrated player taps a moving disc
  // — under a starved renderer the orbit outruns any stale point.
  let pick = null;
  if (attempt < 3) pick = await stablePick();
  if (!pick) {
    const pts = await planetPoints().catch(() => null);
    pick = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
  }
  if (!pick) { await sleep(1200); continue; }
  await T(pick.x, pick.y);
  let present = false;
  for (let i = 0; i < 8 && !present; i++) { await sleep(400); present = await claimPresent(); }
  if (!present) continue;
  const sheetBtn = await findBtn(/Claim Colony Here/i);
  if (sheetBtn) { await T(sheetBtn.x, sheetBtn.y); picked = true; }
}
check("world-claimed", picked);

// ---------- LEG 1: the guided battle — his voice ----------
const sceneId = await waitFor(() => battleProbe(`p.sceneId`), 150000, "guided battle mount");
check("door-battle-mounted", sceneId === "guided-first-battle", `scene=${sceneId}`);
const commsFace = await waitFor(() => byTestId("comms-adjutant-face"), 90000, "adjutant comms face");
check("battle-comms-face", !!commsFace, commsFace ? "his face rides his comms bubble" : "no comms-adjutant-face element");
const bubbleText = await evaluate(page, `(() => { const img = document.querySelector('[data-testid="comms-adjutant-face"]'); const b = img && img.closest('button'); return b ? b.textContent : ''; })()`).catch(() => "");
check("battle-comms-line", /VASKAR/i.test(bubbleText || "") && /adjutant/i.test(bubbleText || ""), (bubbleText || "").slice(0, 90));
const speaker = await waitFor(() => byTestId("tutorial-adjutant-speaker"), 30000, "lesson speaker header");
check("battle-lesson-speaker", !!speaker && /Vaskar/.test(speaker.text || ""), speaker ? speaker.text.slice(0, 60) : "no speaker header");
await shot("battle-his-voice");

// Exit by the scene's own close — the story's trigger.
let sceneGone = false;
for (let i = 0; i < 10 && !sceneGone; i++) {
  const still = await battleProbe(`p.sceneId`).catch(() => null);
  if (!still) { sceneGone = true; break; }
  const closeBtn = await hitScrolled("battle-scene-close").catch(() => null);
  if (closeBtn && !closeBtn.covered) await T(closeBtn.x, closeBtn.y);
  await sleep(1200);
}
check("battle-exited", sceneGone);

// ---------- LEG 2: THE MEET (the seam: immediately before the account) --
// Post-exit state dump FIRST (the first run died blind here): what does
// the page actually show once the scene is gone?
await sleep(2500);
await shot("post-exit-state");
const postExitDump = await evaluate(page, `(() => ({
  meet: !!document.querySelector('[data-testid="adjutant-meet"]'),
  authForm: /Create an account/i.test(document.body.innerText || ''),
  bodyStart: (document.body.innerText || '').slice(0, 220),
  htmlStart: document.body.innerHTML.slice(0, 300),
  ls: Object.keys(localStorage).filter(k => /door|adjutant|tutorial/i.test(k)),
}))()`).catch((e) => ({ error: String(e).slice(0, 160) }));
console.log("[adjutant] post-exit dump:", JSON.stringify(postExitDump));
const meet = await waitFor(() => byTestId("adjutant-meet"), 30000, "the meet");
check("meet-appears-after-exit", !!meet, "battle exit → meet (prologue joins ahead of this slot in the merged order)");
const meetFace = await byTestId("adjutant-meet-face").catch(() => null);
check("meet-face", !!meetFace);
await shot("the-meet");
await tapTestId("adjutant-meet-next").catch(() => false);
await sleep(700);
const beat2 = await byTestId("adjutant-meet").catch(() => null);
check("meet-beat-2", !!beat2 && /appointment/i.test(beat2.text || ""), (beat2?.text || "").slice(0, 80));
await tapTestId("adjutant-meet-done").catch(() => false);
const authUp = await waitFor(async () => {
  const t = await bodyText().catch(() => "");
  return /Create an account|Create Account/i.test(t) ? t : null;
}, 30000, "auth after meet");
check("meet-hands-to-auth", !!authUp);

// ---------- LEG 3: signup → founding (the posting) ----------
const ACCOUNT = "AdjCrew" + String(Date.now()).slice(-6);
let stuck = false;
for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Adj!CrewPass1");
  await sleep(900);
  stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
}
check("signup-inputs-stick", stuck);
const createBtn = await findBtn(/Create Account/i);
check("signup-button", !!createBtn && !createBtn.disabled, createBtn?.text || "none");
// Submit with the founding drive's retry: on a loaded box the create
// round-trip can die silently and the form simply stands — re-tap.
let formGone = false;
for (let attempt = 0; attempt < 4 && !formGone; attempt++) {
  const b = attempt === 0 ? createBtn : await findBtn(/Create Account/i).catch(() => null);
  if (b) await T(b.x, b.y);
  const t0 = Date.now();
  while (Date.now() - t0 < 25000 && !formGone) {
    const t = await bodyText().catch(() => "");
    if (!/Create an account/i.test(t || "")) formGone = true;
    else await sleep(1000);
  }
}
check("signup-submitted", formGone);
const foundingUp = await waitFor(async () => {
  const t = await bodyText().catch(() => "");
  return /Choose Your Legend|FOUNDING A COLONY/i.test(t) ? t : null;
}, 45000, "founding screen");
check("founding-screen", !!foundingUp);
for (let i = 0; i < 6; i++) {
  const got = await findBtn("Got it", true).catch(() => null);
  if (!got) break;
  await T(got.x, got.y);
  await sleep(900);
}
const race = await findBtn(/draconian/i);
if (race) { await T(race.x, race.y); await sleep(800); }
await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Adjutant Cradle");
await sleep(500);
const foundBtn = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
check("founding-button", !!foundBtn && !foundBtn.disabled, foundBtn?.text || "none");
if (foundBtn) await T(foundBtn.x, foundBtn.y);
const shellUp = await waitFor(() => hasBottomNav(), 60000, "game shell");
check("founded-shell", !!shellUp, `account ${ACCOUNT}`);

// ---------- LEG 4: the walk-in (his guidance) ----------
// The battle act was LEFT, not finished, so the shell's every-open
// intro re-stands it — leave it by its own close, re-enter the Cradle
// place, reload (the D3 second load), and repeat. The founding drive
// proved this exact road 19/19; this leg mirrors it.
async function leaveStandingBattle() {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const closeBtn = await hitScrolled("battle-scene-close").catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    if (!closeBtn.covered) await T(closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await byTestId("battle-scene-close").catch(() => null);
    if (!still) sceneGone = true;
  }
  return sceneGone;
}
async function enterColonyTab() {
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
}
await leaveStandingBattle();
await enterColonyTab();
await page.send("Page.reload", { ignoreCache: false });
await waitFor(() => hasBottomNav(), 60000, "shell after reload");
await leaveStandingBattle();
await enterColonyTab();
const walkCard = await waitFor(() => byTestId("walkthrough-card"), 90000, "cradle walkthrough");
check("walkthrough-fires", !!walkCard);
const walkSpeaker = await byTestId("walkthrough-adjutant-speaker").catch(() => null);
check("walkin-his-face", !!walkSpeaker && /Vaskar/.test(walkSpeaker.text || ""), walkSpeaker ? walkSpeaker.text.slice(0, 60) : "no walkthrough speaker");
await shot("walkin-with-him");
// Walk it through (Next until the card closes) — never Skip: finishing
// is what marks the place walked for the appointment gate... (Skip
// marks it too in framework terms; walking is the player's road.)
let walkGone = false;
for (let i = 0; i < 14 && walkCard && !walkGone; i++) {
  const card = await byTestId("walkthrough-card").catch(() => null);
  if (!card) { walkGone = true; break; }
  const next = await hitScrolled("walk-next").catch(() => null);
  if (next && !next.covered) await T(next.x, next.y);
  else await sleep(1000);
  await sleep(800);
}
check("walkthrough-completed", !!walkCard && walkGone);

// ---------- LEG 5: THE APPOINTMENT (the real verb) ----------
const appt = await waitFor(() => byTestId("adjutant-appointment"), 45000, "appointment card");
check("appointment-card-appears", !!appt, appt ? appt.text.slice(0, 80) : "card never stood");
await shot("the-appointment");
if (appt) {
  await tapTestId("adjutant-appoint").catch(() => false);
  const cardGone = await waitFor(async () => ((await byTestId("adjutant-appointment")) ? null : true), 30000, "appointment card retires");
  check("appointment-card-retires", !!cardGone);
}
// Hall proof: his portrait hangs in the roster and the post line reads
// the Helm — the appointment write, read back on a different surface.
const heroesBtn = await findBtn(/^Heroes$/i) || await findBtn(/Heroes/i);
check("heroes-nav", !!heroesBtn, heroesBtn?.text || "none");
if (heroesBtn) { await T(heroesBtn.x, heroesBtn.y); await sleep(2500); }
const post = await waitFor(() => byTestId("hall-post-adjutant-vaskar"), 30000, "hall post line");
check("hall-post-is-helm", !!post && /Helm/i.test(post.text || ""), post ? post.text.slice(0, 60) : "no hall-post-adjutant-vaskar");
const portrait = await evaluate(page, `(() => { const img = document.querySelector('[data-testid="hall-portrait-adjutant-vaskar"]'); return img ? img.getAttribute('src') : null; })()`).catch(() => null);
check("hall-portrait-is-his", portrait === "/art/heroes/hero-adjutant-vaskar.webp", String(portrait));
await shot("hall-his-post");

// ---------- verdict ----------
check("zero-exceptions", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
const failed = results.filter((r) => !r.ok);
console.log(`\n[adjutant] ===== ${results.length - failed.length}/${results.length} PASS · taps=${tapCount} · exceptions=${exceptions.length} =====`);
for (const e of exceptions.slice(0, 10)) console.log(`[adjutant] EXC: ${e}`);
process.exit(failed.length ? 1 : 0);
