// ============================================================================
// INTERFACE FOLD-IN CHECK — the owner's Nov 10 2026 ruling "Fold it into
// the dials too", driven at phone size (390x844, touch) against a local
// build of THIS tree. The retired Interface-text-size preset control
// (Normal/Large/Larger, a root font-size scale) is folded into the HUD
// text dial: one text control, a stored preset migrating into the dial.
//
// The device record is SEEDED before founding with the legacy shape a
// pre-fold player would carry: { lang, chosen:true, textSize:"larger" }
// and NO hudText — the migration's exact input.
//
//   F0 · FOUNDED + SETTLED on the seeded record.
//   F1 · THE CONTROL IS GONE — Settings opens by its ribbon door; the
//        Display section carries no settings-text-size block, no
//        "Interface text size" copy, while both dial boxes stand.
//   F2 · THE MIGRATION OPENS AT THE CARRIED SIZE — the HUD text box
//        reads 1.3 (the "larger" pencil), the stored record still has
//        NO hudText of its own (the size came from the migration, not
//        a write), <html> carries NO data-text-size attribute, and a
//        Cradle token word measures 14px x 1.3 = 18.2px.
//   F3 · THE TYPED NUMBER MOVES THE WORDS — 0.6 typed into the real
//        HUD text box: the record gains hudText 0.6, the Cradle word
//        re-prices to 14 x 0.6 = 8.4px, live, no reload.
//   F4 · PERSISTENCE + THE DIAL WINS — reload: the record still
//        carries hudText 0.6 AND the dead textSize "larger"; the dial
//        still resolves 0.6 (the explicit number beats the preset),
//        and the Cradle word still measures 8.4px with no Settings
//        visit.
//   F5 · THE GATE ANSWERS TO THE DIAL — the record's chosen flag is
//        cleared (the dial number kept) and the page reloads: the
//        first-run language gate stands, and its title — text the
//        preset's root scale used to own and NO dial reached before
//        this build — measures 18px x 0.6 = 10.8px. The record's dial
//        is then set to 1.3 (the dial's own storage seam) and the
//        gate re-measures at 18 x 1.3 = 23.4px.
//   F6 · 0 JS exceptions anywhere in the run.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.37 FLOW_TLS_PORT=443 \
//   FLOW_CDP_PORT=9757 FLOW_PORT=4897 NO_PROXY=127.0.0.37,127.0.0.1,localhost \
//   bun flow-check/interface-foldin-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-interface-foldin/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4897);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const STAMP = String(Date.now()).slice(-6);
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-foldin";
const ACCOUNT = `FoldIn${STAMP}`;
const PW = "Fold!Pass2026x";

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[foldin] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) { try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {} }
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, from dials-widen-check) ----------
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
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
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
const typeDial = (testid, value) => evaluate(page, `(() => {
  const inp = document.querySelector('[data-testid="${testid}"]');
  if (!inp) return false;
  inp.scrollIntoView({ block: 'center' });
  inp.focus();
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(String(value))});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  inp.blur();
  return true;
})()`);
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`).catch(() => null);
const deviceRec = () => evaluate(page, `(() => { try { return JSON.parse(localStorage.getItem('dse.device.v1') || 'null'); } catch { return null; } })()`).catch(() => null);
const setDeviceRec = (rec) => evaluate(page, `(() => { try { localStorage.setItem('dse.device.v1', ${JSON.stringify(JSON.stringify(rec))}); return true; } catch { return false; } })()`).catch(() => false);
const patchDeviceRec = (patch) => evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); localStorage.setItem('dse.device.v1', JSON.stringify({ ...r, ...${JSON.stringify(patch)} })); return true; } catch { return false; } })()`).catch(() => false);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[foldin] waitFor TIMEOUT: ${label}`);
  return null;
}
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

/** The Cradle's token word (text-sm rides --hud-ts), measured. */
const cradleTokFs = () => evaluate(page, `(() => {
  const panel = document.querySelector('.shell-body .dial-panel, .shell-body .dial-plate') || document.querySelector('.dial-panel, .dial-plate');
  const body = document.querySelector('.shell-body') || document;
  const el = (panel && panel.querySelector('.text-sm')) || body.querySelector('.text-sm');
  return el ? Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10 : null;
})()`).catch(() => null);

// ---------- boot (house pattern; stamp assertion before any leg) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[foldin] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[foldin] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  const bindIp = process.env.FLOW_BIND_IP || "127.0.0.1";
  const tlsPort = Number(process.env.FLOW_TLS_PORT || 443);
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(tlsPort, bindIp); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[foldin] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[foldin] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
{
  const myHead = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
  if (!shellHealth || shellHealth.serverBuild !== myHead) {
    console.error(`[foldin] FATAL: the server on ${LOCAL_BASE} is not this tree (health serverBuild=${shellHealth?.serverBuild ?? "?"} vs HEAD ${myHead}) — port collision; pick free ports and rerun.`);
    serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(2);
  }
  console.log(`[foldin] stamp verified: the answering server is this tree @ ${myHead}`);
}
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- the founding choreography (dials-widen-check's road) ----------
async function foundColony(account, colonyName) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const firstReady = await waitReady(180000);
  if (!firstReady) return false;
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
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
  const pts = await planetPoints().catch(() => null);
  console.log(`[foldin] founding: planets=${pts ? pts.length : "none"}`);
  if (pts && pts.length) {
    const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
    await T(pick.x, pick.y);
    await sleep(2800);
    const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
    console.log(`[foldin] founding: claim=${claim ? claim.text : "none"}`);
    if (claim) { await T(claim.x, claim.y); await sleep(3000); }
  }
  t = await bodyText();
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await T(got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await T(race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
    await sleep(500);
    for (let attempt = 0; attempt < 3; attempt++) {
      const fb = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i);
      console.log(`[foldin] founding: found-btn attempt ${attempt}: ${fb ? fb.text : "none"}`);
      if (!fb) break;
      await T(fb.x, fb.y); await sleep(6000);
      if (await inGame()) break;
    }
  }
  const endT = await bodyText().catch(() => "");
  return (await inGame()) || /Choose your ground/i.test(endT);
}
async function settleShell() {
  for (let round = 0; round < 24; round++) {
    const settle = await findBtn(/Settle on the surveyed ground/i).catch(() => null);
    if (settle && !settle.disabled) { await T(settle.x, settle.y); await sleep(2000); continue; }
    const skip = await findBtn(/Skip/i).catch(() => null);
    if (skip && !skip.disabled) { await T(skip.x, skip.y); await sleep(1500); continue; }
    const next = await findBtn(/Next|Continue|Got it/i).catch(() => null);
    if (next && !next.disabled) { await T(next.x, next.y); await sleep(1500); continue; }
    if (await inGame()) {
      await sleep(1200);
      const skipLate = await findBtn(/Skip/i).catch(() => null);
      const settleLate = await findBtn(/Settle on the surveyed ground/i).catch(() => null);
      if (!skipLate && !settleLate && (await inGame())) return true;
    }
    await sleep(1200);
  }
  return inGame();
}
async function clearCornerCards() {
  for (let i = 0; i < 8; i++) {
    const beat = await byTestId("settings-beat-float").catch(() => null);
    if (beat) {
      const notNow = await findBtn("Not now", true).catch(() => null);
      if (notNow && !notNow.disabled) { await T(notNow.x, notNow.y); await sleep(900); continue; }
      await evaluate(page, `(() => { const f = document.querySelector('[data-testid="settings-beat-float"]'); const b = f && [...f.querySelectorAll('button')].find(x => /close|dismiss|✕|×/i.test(x.getAttribute('aria-label') || '') || /✕|×/.test(x.textContent || '')); if (b) b.click(); })()`).catch(() => {});
      await sleep(900);
      continue;
    }
    const walk = await byTestId("walkthrough-card-float").catch(() => null);
    if (walk) {
      const next = await byTestId("walk-next").catch(() => null);
      if (next && !next.covered) { await T(next.x, next.y); await sleep(900); continue; }
      await evaluate(page, `(() => { const f = document.querySelector('[data-testid="walkthrough-card-float"]'); const b = f && [...f.querySelectorAll('button')].find(x => /close|dismiss|✕|×/i.test(x.getAttribute('aria-label') || '') || /✕|×/.test(x.textContent || '')); if (b) b.click(); })()`).catch(() => {});
      await sleep(900);
      continue;
    }
    const got = await findBtn("Got it", true).catch(() => null);
    if (got && !got.disabled) { await T(got.x, got.y); await sleep(900); continue; }
    break;
  }
}
async function gotoTab(id) {
  const el = await byTestId(`nav-${id}`).catch(() => null);
  if (el && !el.covered) { await T(el.x, el.y); }
  else {
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-${id}"]'); if (b) b.click(); })()`).catch(() => {});
  }
  await sleep(1800);
}
async function openGreatHall() {
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) {
    if (await testIdPresent("cradle-overview")) return true;
    await clearCornerCards();
    if (await testIdPresent("cradle-overview")) return true;
    const door = await findBtn(/Great Hall/i).catch(() => null);
    if (door && !door.disabled) { await T(door.x, door.y); }
    await sleep(1500);
  }
  return testIdPresent("cradle-overview");
}
async function gotoCradleHall() {
  await gotoTab("colony");
  await clearCornerCards();
  if (!(await testIdPresent("cradle-overview"))) await openGreatHall();
}
async function openSettings() {
  const door = await byTestId("settings-door").catch(() => null);
  if (door && !door.covered) { await T(door.x, door.y); }
  else {
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="settings-door"]'); if (b) b.click(); })()`).catch(() => {});
  }
  return waitFor(() => testIdPresent("settings-hud-scale"), 12000, "settings sheet");
}
async function closeSettings() {
  const close = await evaluate(page, `(() => {
    const panel = document.querySelector('.sheet-panel');
    if (!panel) return null;
    const btns = [...panel.querySelectorAll('button')];
    const c = btns.find(x => /close/i.test(x.getAttribute('aria-label') || '') || /✕|×/.test(x.textContent || ''));
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (close) { await T(close.x, close.y); await sleep(1200); }
  if (await testIdPresent("settings-hud-scale")) {
    await T(20, 120);
    await sleep(1200);
  }
  return !(await testIdPresent("settings-hud-scale"));
}

// ---------- the run ----------
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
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
try {
  // Seed the legacy record BEFORE the app ever loads on this device:
  // a pre-fold player's storage — the preset set, no dial number.
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(4000);
  const seeded = await setDeviceRec({ lang: "en", chosen: true, textSize: "larger" });
  console.log(`[foldin] seeded legacy record: ${seeded}`);
  await page.send("Page.reload", { ignoreCache: true });
  await sleep(3000);

  const founded = await foundColony(ACCOUNT, "Foldin Cradle");
  leg("F0: account founded on the seeded legacy record", founded, `account=${ACCOUNT}`);
  if (!founded) { await shot("f0-not-founded"); throw new Error("founding failed"); }
  const settled = await settleShell();
  leg("F0b: the door sequence settled to the shell", settled);
  if (!settled) await shot("f0b-not-settled");

  // ---- F1 + F2: Settings on the migrated record ----
  const sheetOpen = await openSettings();
  leg("F1a: Settings opens by its ribbon door", !!sheetOpen);
  const sheetProbe = await evaluate(page, `(() => {
    const panel = document.querySelector('.sheet-panel');
    const txt = panel ? (panel.innerText || '') : '';
    return {
      presetBlock: !!document.querySelector('[data-testid="settings-text-size"]'),
      presetCopy: /Interface text size/i.test(txt),
      hudScaleBox: !!document.querySelector('[data-testid="settings-hud-scale-input"]'),
      hudTextBox: !!document.querySelector('[data-testid="settings-hud-text-input"]'),
      hudTextVal: (document.querySelector('[data-testid="settings-hud-text-input"]') || {}).value ?? null,
      htmlAttr: document.documentElement.getAttribute('data-text-size'),
      rootFs: getComputedStyle(document.documentElement).fontSize,
    };
  })()`).catch(() => null);
  leg("F1b: the Interface text size control is GONE from Settings (no block, no copy) — both dial boxes stand",
    !!sheetProbe && !sheetProbe.presetBlock && !sheetProbe.presetCopy && sheetProbe.hudScaleBox && sheetProbe.hudTextBox,
    JSON.stringify(sheetProbe));
  const recSeeded = await deviceRec();
  leg("F2: the 'larger' record opens with the dial at the carried size 1.3 — migration, not a write; no data-text-size attribute; root font size untouched",
    !!sheetProbe && Number(sheetProbe.hudTextVal) === 1.3 && !!recSeeded && !("hudText" in recSeeded) && recSeeded.textSize === "larger" && sheetProbe.htmlAttr === null && sheetProbe.rootFs === "16px",
    `dialBox=${sheetProbe?.hudTextVal} record=${JSON.stringify(recSeeded && { textSize: recSeeded.textSize, hudText: recSeeded.hudText ?? null })} attr=${sheetProbe?.htmlAttr} rootFs=${sheetProbe?.rootFs}`);
  await closeSettings();
  await gotoCradleHall();
  const tok13 = await cradleTokFs();
  leg("F2b: text stands at the carried scale — the Cradle's token word measures 14 x 1.3 = 18.2px",
    tok13 === 18.2, `tokFs=${tok13}`);
  await shot("f2-cradle-at-carried-13");

  // ---- F3: the typed number moves the words ----
  await openSettings();
  const typed = await typeDial("settings-hud-text-input", "0.6");
  await sleep(600);
  const recTyped = await deviceRec();
  leg("F3a: typing 0.6 into the real HUD text box lands hudText 0.6 on the record",
    typed && recTyped?.hudText === 0.6,
    `record=${JSON.stringify(recTyped && { hudText: recTyped.hudText, textSize: recTyped.textSize ?? null })}`);
  await closeSettings();
  await gotoCradleHall();
  const tok06 = await cradleTokFs();
  leg("F3b: the words re-price live to the typed number — token word 14 x 0.6 = 8.4px",
    tok06 === 8.4, `tokFs=${tok06}`);

  // ---- F4: persistence + the explicit dial beats the dead preset ----
  await page.send("Page.reload", { ignoreCache: true });
  await sleep(6000);
  await settleShell();
  await gotoCradleHall();
  const recAfter = await deviceRec();
  const tokAfter = await cradleTokFs();
  leg("F4: after reload the record still carries hudText 0.6 beside the dead 'larger' — and 0.6 is what stands (8.4px), no Settings visit",
    recAfter?.hudText === 0.6 && recAfter?.textSize === "larger" && tokAfter === 8.4,
    `record=${JSON.stringify(recAfter && { hudText: recAfter.hudText, textSize: recAfter.textSize ?? null })} tokFs=${tokAfter}`);
  await shot("f4-after-reload");

  // ---- F5: the gate — the preset's old surface answers to the dial ----
  // The gate's chosen test is !!(pinned ?? stored): a record still
  // carrying a stored lang reads as chosen no matter what the chosen
  // flag says — so standing the gate takes the lang OUT of the
  // record (a device that never picked: the browser's en-US still
  // resolves the gate's language, but chosen resolves false and the
  // picker stands). hudText and the dead preset ride along untouched.
  await patchDeviceRec({ chosen: false, lang: null });
  await page.send("Page.reload", { ignoreCache: true });
  await sleep(5000);
  const gate1 = await evaluate(page, `(() => {
    const g = document.querySelector('[data-testid="language-gate"]');
    const title = document.getElementById('lang-gate-title');
    return { gate: !!g, titleFs: title ? Math.round(parseFloat(getComputedStyle(title).fontSize) * 10) / 10 : null };
  })()`).catch(() => null);
  leg("F5a: the language gate stands, and its title — the text the preset used to own — is priced by the dial: 18 x 0.6 = 10.8px",
    !!gate1 && gate1.gate && gate1.titleFs === 10.8,
    JSON.stringify(gate1));
  await shot("f5-gate-at-06");
  await patchDeviceRec({ hudText: 1.3 });
  await page.send("Page.reload", { ignoreCache: true });
  await sleep(5000);
  const gate2 = await evaluate(page, `(() => {
    const g = document.querySelector('[data-testid="language-gate"]');
    const title = document.getElementById('lang-gate-title');
    return { gate: !!g, titleFs: title ? Math.round(parseFloat(getComputedStyle(title).fontSize) * 10) / 10 : null };
  })()`).catch(() => null);
  leg("F5b: the same gate title follows the dial number up: 18 x 1.3 = 23.4px",
    !!gate2 && gate2.gate && gate2.titleFs === 23.4,
    JSON.stringify(gate2));
  await shot("f5-gate-at-13");

  // ---- F6: exceptions ----
  leg("F6: 0 JS exceptions in the whole run", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
} catch (err) {
  leg("drive completed without a fatal", false, String(err?.message || err).slice(0, 200));
  await shot("fatal");
} finally {
  console.log(`\n[foldin] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
  try { proc.kill("SIGKILL"); } catch {}
  serverProc.kill("SIGKILL");
  tlsProc.kill("SIGKILL");
  process.exit(failures ? 1 : 0);
}
