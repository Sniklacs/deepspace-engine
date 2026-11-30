// ============================================================================
// PROLOGUE-PACKAGE CHECK — the owner's Nov 6 2026 ruling, driven at phone
// size (390×844, touch) against a local build of THIS tree:
//
//   "I don't wanna [see the prologue] once and then never seen again.
//    I wanna hard button, skip prolog button. And you can put that in
//    the setting with the toggle on off."
//
//   S1 · THE CRADLE DOOR — in the shell, the Cradle menu's "Watch the
//        Prologue" row stands the film up; its own Skip ends it; the
//        player lands back on the shell surface he stood on.
//   S2 · THE SETTINGS SECTION — the Prologue section stands in
//        Settings: the Watch button and the auto-play toggle, the
//        toggle reading ON (the shipped default).
//   S3 · THE SETTINGS DOOR — the Watch button in Settings plays the
//        film too, and Skip returns the player to the shell.
//   S4 · THE TOGGLE PERSISTS — flip auto-play OFF, reload, and the
//        switch still reads OFF on the device record.
//   D1 · DOOR, TOGGLE ON (default) — a fresh claim serves the film
//        first, exactly as the shipped door does.
//   D2 · DOOR, TOGGLE OFF — a fresh claim with the toggle off serves
//        NO film: the meet follows directly, and the seen flag is
//        still unwritten afterwards (off is a closed door, not a
//        serving in disguise).
//
// Run: cd site && bun flow-check/prologue-package-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-prologue-package/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4731);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILES = {
  shell: process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-prologue-pkg-shell",
  doorOn: "/home/hatch/workspace/.flow-profile-prologue-pkg-door-on",
  doorOff: "/home/hatch/workspace/.flow-profile-prologue-pkg-door-off",
};
const ACCOUNT = "PrologueCrew" + String(Date.now()).slice(-6);
const GOOD_PW = "Prologue!Pass2026x";

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[prologue-pkg] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) {
  try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, from battle-door / catchup) ----------
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 160) };
})()`);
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
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
const lsGet = (key) => evaluate(page, `(() => { try { return localStorage.getItem(${JSON.stringify(key)}); } catch { return null; } })()`).catch(() => null);
const segSelected = (testid) => evaluate(page, `(() => {
  const box = document.querySelector('[data-testid="${testid}"]');
  if (!box) return null;
  const sel = box.querySelector('[role="tab"][aria-selected="true"]');
  return sel ? sel.textContent.trim() : null;
})()`);
const segTap = (testid, label) => evaluate(page, `(() => {
  const box = document.querySelector('[data-testid="${testid}"]');
  if (!box) return null;
  const b = [...box.querySelectorAll('[role="tab"], button')].find(x => x.textContent.trim() === ${JSON.stringify(label)});
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
// PROBE FIX (coordinator, Nov 6 2026): the first run's S2/S4 legs failed
// because the probe never scrolled — the Cradle sheet's Settings row and
// the Settings sheet's Prologue section both live below the fold of their
// scrollable sheets, so geometry-based finders/taps aimed at off-viewport
// rects. The product was verified correct by eye (S1 menu shot shows the
// Watch row; SettingsSheet §3.6 is unconditional). Scroll the real control
// into view, then aim.
const scrollToBtn = (text) => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => (x.innerText || "").trim().startsWith(${JSON.stringify(text)}));
  if (!b) return false;
  b.scrollIntoView({ block: "center" });
  return true;
})()`).catch(() => false);
const scrollToTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return false;
  el.scrollIntoView({ block: "center" });
  return true;
})()`).catch(() => false);
// btnPoint: the tappable center of a button whose visible text STARTS WITH
// the given title. RowButton rows carry title + sub in one button, so exact
// and $-anchored matches can never hit them (run 3's S2 red: the Settings
// row stood scrolled into view, untapped). Starts-with is the row's shape.
const btnPoint = (text) => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => (x.innerText || "").trim().startsWith(${JSON.stringify(text)}));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`).catch(() => null);
async function waitReady(ms = 180000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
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
    await T(x.x, x.y);
    await sleep(1000);
  }
};
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const head = [...document.querySelectorAll('div, h1, h2, h3')].find(d => /THE DAILY DEBRIEF/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200);
      let box = head;
      while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '✕')) box = box.parentElement;
      if (!box) return null;
      const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await T(x.x, x.y);
    await sleep(1200);
  }
};

// ---------- boot (house pattern: build + serve dist + TLS front) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") {
  for (const p of Object.values(PROFILES)) await rm(p, { recursive: true, force: true });
}
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9563}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[prologue-pkg] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[prologue-pkg] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[prologue-pkg] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[prologue-pkg] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

async function withBrowser(profile, fn) {
  const { proc, wsUrl } = await launchChrome(profile, { worldHost: WORLD_HOST });
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
  });
  await emulate(page, { width: 390, height: 844, dpr: 2 });
  try { await fn(); } finally {
    try { proc.kill("SIGKILL"); } catch {}
    page = null;
    await sleep(800);
  }
}

// The film stands — or it doesn't. Shared by every replay/door leg.
const filmUp = async () => !!(await byTestId("door-prologue").catch(() => null));
const skipFilm = async () => {
  const skip = await byTestId("door-prologue-skip").catch(() => null);
  if (!skip) return false;
  await T(skip.x, skip.y);
  await sleep(1600);
  return !(await filmUp());
};

// ============================================================================
// PART 1 — THE SHELL: sign up, found, then both replay doors + the toggle
// ============================================================================
await withBrowser(PROFILES.shell, async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const firstReady = await waitReady(180000);
  let founded = false;
  if (firstReady) {
    let t = await bodyText();
    if (/Create an account/i.test(t)) {
      const cont = await findBtn(/continue/i);
      if (cont) { await T(cont.x, cont.y); await sleep(1500); }
    }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
    await sleep(400);
    const b = await findBtn(/Create Account/i);
    if (b) { await T(b.x, b.y); await sleep(5000); }
    t = await bodyText();
    if (/Choose your language/i.test(t)) {
      const en = await findBtn(/English/i);
      if (en) { await T(en.x, en.y); await sleep(600); }
      const cont = await findBtn(/Continue/i);
      if (cont) { await T(cont.x, cont.y); await sleep(3000); }
    }
    let pts = await planetPoints().catch(() => null);
    if (pts && pts.length) {
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      await T(pick.x, pick.y);
      await sleep(2800);
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await T(claim.x, claim.y); await sleep(3000); }
    }
    t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await T(got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await T(race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Prologue Cradle");
      await sleep(500);
      const fb = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i);
      if (fb) { await T(fb.x, fb.y); await sleep(6000); }
    }
    founded = await inGame();
  }
  leg("shell: account founded and in game", founded, `account=${ACCOUNT} serverBuild=${shellHealth?.serverBuild ?? "?"}`);
  if (!founded) { await shot("s0-not-founded"); return; }
  await dismissDebrief();
  await dismissCard();

  // ---- S1: the Cradle menu door ----
  {
    const idn = await byTestId("ribbon-identity").catch(() => null);
    if (idn) await T(idn.x, idn.y);
    await sleep(1200);
    const row = await findBtn(/Watch the Prologue/i).catch(() => null);
    leg("S1 cradle door: the Watch the Prologue row stands in the Cradle menu", !!row, row ? row.text : "row not found");
    await shot("s1-cradle-menu");
    if (row) await T(row.x, row.y);
    await sleep(1800);
    const upNow = await filmUp();
    const skip = await byTestId("door-prologue-skip").catch(() => null);
    leg("S1 cradle door: the film stands, its Skip uncovered", upNow && !!skip && !skip.covered, `film=${upNow} skip=${JSON.stringify(skip && { covered: skip.covered })}`);
    await shot("s1-film-from-cradle");
    const back = upNow ? await skipFilm() : false;
    const ribbonBack = !!(await byTestId("ribbon-identity").catch(() => null));
    const t = await bodyText().catch(() => "");
    leg("S1 cradle door: Skip returns the player to his shell surface", back && ribbonBack && !/Create an account/i.test(t), `filmGone=${back} ribbon=${ribbonBack}`);
    await shot("s1-back-in-shell");
  }

  // ---- S2/S3: the Settings section + its Watch door ----
  const openSettings = async () => {
    const idn = await byTestId("ribbon-identity").catch(() => null);
    if (idn) await T(idn.x, idn.y);
    await sleep(1100);
    // The Settings row sits below the fold of the Cradle sheet's Commands
    // list — scroll it into view before aiming, and aim by starts-with:
    // the row's button text is "Settings" + its sub line, so the original
    // exact / $-anchored finders could never match it (probe fix).
    await scrollToBtn("Settings");
    await sleep(500);
    // The sheet scrolls smooth — re-center and let it fully settle before
    // measuring, or the tap lands where the row was mid-scroll (run 4's
    // post-reload S4 read raced exactly this).
    await scrollToBtn("Settings");
    await sleep(600);
    const row = await btnPoint("Settings");
    if (!row) return false;
    await T(row.x, row.y);
    await sleep(1300);
    await scrollToTestId("settings-prologue-autoplay");
    await sleep(400);
    return !!(await byTestId("settings-watch-prologue").catch(() => null));
  };
  {
    const opened = await openSettings();
    const autoBox = await byTestId("settings-prologue-autoplay").catch(() => null);
    const sel = opened ? await segSelected("settings-prologue-autoplay").catch(() => null) : null;
    leg("S2 settings: the Prologue section stands — Watch button + toggle, reading ON by default", opened && !!autoBox && sel === "On", `opened=${opened} toggleBox=${!!autoBox} selected=${sel}`);
    await shot("s2-settings-prologue");
    if (opened) {
      await scrollToTestId("settings-watch-prologue");
      await sleep(400);
      const btn = await byTestId("settings-watch-prologue");
      await T(btn.x, btn.y);
      await sleep(1800);
      const upNow = await filmUp();
      leg("S3 settings door: the Watch button plays the film", upNow);
      await shot("s3-film-from-settings");
      const back = upNow ? await skipFilm() : false;
      const ribbonBack = !!(await byTestId("ribbon-identity").catch(() => null));
      leg("S3 settings door: Skip returns the player to his shell surface", back && ribbonBack, `filmGone=${back} ribbon=${ribbonBack}`);
    }
  }

  // ---- S4: the toggle persists on the device record ----
  {
    const opened = await openSettings();
    let flipped = false;
    if (opened) {
      const off = await segTap("settings-prologue-autoplay", "Off").catch(() => null);
      if (off) { await T(off.x, off.y); await sleep(500); flipped = (await segSelected("settings-prologue-autoplay")) === "Off"; }
    }
    const rec = await lsGet("dse.device.v1");
    let recOff = false;
    try { recOff = JSON.parse(rec || "{}").prologueAutoplay === false; } catch {}
    leg("S4 toggle: OFF writes the device record", flipped && recOff, `selected=${flipped} record=${recOff}`);
    // Reload and read it back where a player would.
    await page.send("Page.navigate", { url: `${BASE}/play` });
    await waitReady(120000);
    await sleep(2000);
    await dismissDebrief();
    await dismissCard();
    const opened2 = await openSettings();
    let sel2 = null;
    if (opened2) {
      for (let i = 0; i < 5 && sel2 === null; i++) {
        sel2 = await segSelected("settings-prologue-autoplay").catch(() => null);
        if (sel2 === null) await sleep(600);
      }
    }
    let diag2 = "";
    if (sel2 !== "Off") {
      // DIAGNOSTIC (coordinator, run 6): when this readback misses, say WHERE
      // it died — sheet absent, box absent, or no tab selected — plus the
      // record's own word, in the leg line itself.
      diag2 = await evaluate(page, `(() => {
        const ids = [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter(t => t && t.includes('settings'));
        const box = document.querySelector('[data-testid="settings-prologue-autoplay"]');
        const tabs = box ? [...box.querySelectorAll('[role="tab"]')].map(t => (t.innerText || "").trim() + ":" + t.getAttribute('aria-selected')) : [];
        let rec = "none"; try { const r = JSON.parse(localStorage.getItem("dse.device.v1") || "null"); rec = r ? String(r.prologueAutoplay) : "null-rec"; } catch { rec = "err"; }
        return JSON.stringify({ opened2: ${opened2 ? "true" : "false"}, settingsIds: ids, box: !!box, tabs, record: rec });
      })()`).catch((e) => "diag-err:" + String(e).slice(0, 80));
    }
    leg("S4 toggle: after a reload the switch still reads OFF", opened2 && sel2 === "Off", `selected=${sel2} ${diag2}`);
    await shot("s4-toggle-off-persisted");
  }
});

// ============================================================================
// PART 2 — THE DOOR: the claim road, toggle ON vs OFF (two fresh profiles)
// ============================================================================
async function claimRoad() {
  await page.send("Page.navigate", { url: `${BASE}/` });
  const languageGateUp = () => evaluate(page, `(() => {
    const t = document.body.innerText || '';
    if (!/Choose your language/i.test(t)) return false;
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue');
    if (!b) return false;
    const r = b.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!(top && (top === b || b.contains(top)));
  })()`).catch(() => false);
  for (let i = 0; i < 40; i++) {
    if (await languageGateUp()) {
      const en = await findBtn(/English/i);
      if (en) { await T(en.x, en.y); await sleep(500); }
      const cont = await findBtn(/^Continue$/i);
      if (cont) { await T(cont.x, cont.y); }
      await sleep(1800);
      break;
    }
    const t = await bodyText().catch(() => "");
    if (/TAP TO ENTER/i.test(t) && t.length > 40) break;
    await sleep(700);
  }
  let entered = false;
  for (let attempt = 1; attempt <= 4 && !entered; attempt++) {
    const enter = await findBtn(/tap to enter/i) || await findBtn(/enter/i);
    if (enter) await T(enter.x, enter.y); else await T(195, 422);
    const waitT0 = Date.now();
    while (Date.now() - waitT0 < 6000 && !entered) {
      const sk = await findBtn(/Skip intro/i).catch(() => null);
      const pts = await planetPoints().catch(() => null);
      if (sk || (pts && pts.length)) entered = true;
      else await sleep(500);
    }
  }
  if (!entered) return false;
  let skippedIntro = false;
  const introT0 = Date.now();
  while (Date.now() - introT0 < 90000) {
    const pts = await planetPoints().catch(() => null);
    if (pts && pts.length) break;
    if (!skippedIntro) {
      const sk = await findBtn(/Skip intro/i).catch(() => null);
      if (sk) { await T(sk.x, sk.y); skippedIntro = true; }
    }
    await sleep(600);
  }
  const stablePick = async () => {
    let prev = null;
    for (let i = 0; i < 16; i++) {
      const pts = await planetPoints().catch(() => null);
      const cur = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
      if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 3) return cur;
      if (cur) prev = cur;
      await sleep(800);
    }
    return prev;
  };
  const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
  const claimLanded = () => evaluate(page, `(() => {
    try { if (sessionStorage.getItem('unbound-door-world')) return true; } catch {}
    return location.pathname.includes('/play');
  })()`).catch(() => false);
  let picked = false;
  for (let attempt = 0; attempt < 5 && !picked; attempt++) {
    const pick = await stablePick();
    if (!pick) { await sleep(1200); continue; }
    await T(pick.x, pick.y);
    let present = false;
    for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
    if (!present) continue;
    const sheetBtn = await findBtn(/Claim Colony Here/i);
    if (!sheetBtn) continue;
    await sleep(500);
    if (sheetBtn.y < 0 || sheetBtn.y > 844) continue;
    await T(sheetBtn.x, sheetBtn.y);
    for (let i = 0; i < 16 && !picked; i++) { await sleep(500); picked = await claimLanded(); }
  }
  return picked;
}

// D1 — toggle ON (the default): the film is served first, as shipped.
await withBrowser(PROFILES.doorOn, async () => {
  const claimed = await claimRoad();
  leg("D1 door/on: world claimed, door road taken", claimed);
  let prologueAt = null, meetAt = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 60000 && !(prologueAt && meetAt)) {
    if (!prologueAt && (await filmUp())) {
      prologueAt = Date.now();
      await shot("d1-prologue-served");
      await skipFilm();
      continue;
    }
    if (prologueAt && !meetAt && (await byTestId("adjutant-meet").catch(() => null))) { meetAt = Date.now(); break; }
    await sleep(700);
  }
  leg("D1 door/on: the prologue is served first, the meet follows", !!prologueAt && !!meetAt, `prologue=${!!prologueAt} meet=${!!meetAt}`);
  const seen = await lsGet("unbound-door-prologue-seen");
  leg("D1 door/on: the serving wrote the seen flag", seen != null, `seen=${seen}`);
});

// D2 — toggle OFF (seeded on the device record): no film is served.
await withBrowser(PROFILES.doorOff, async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(120000);
  await evaluate(page, `(() => { try { localStorage.setItem('dse.device.v1', JSON.stringify({ prologueAutoplay: false })); } catch {} })()`);
  const claimed = await claimRoad();
  leg("D2 door/off: world claimed, door road taken", claimed);
  let prologueSeenEver = false, meetAt = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 60000 && !meetAt) {
    if (await filmUp()) prologueSeenEver = true;
    if (await byTestId("adjutant-meet").catch(() => null)) { meetAt = Date.now(); break; }
    await sleep(500);
  }
  leg("D2 door/off: NO prologue is served — the meet follows directly", !prologueSeenEver && !!meetAt, `prologueEver=${prologueSeenEver} meet=${!!meetAt}`);
  await shot("d2-meet-no-prologue");
  const seen = await lsGet("unbound-door-prologue-seen");
  leg("D2 door/off: the seen flag stays unwritten (off is not a serving)", seen == null, `seen=${seen}`);
});

leg("no page exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
console.log(`[prologue-pkg] ${results.filter((r) => r.ok).length}/${results.length} legs PASS`);
serverProc.kill("SIGKILL");
tlsProc.kill("SIGKILL");
process.exit(failures ? 1 : 0);
