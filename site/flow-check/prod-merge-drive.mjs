// PRODUCTION MERGE DRIVE — drives the MERGED tree (TEST mainline 4bbbcdf +
// production landing line 746a6b8, merge 14915dd) as a WATCHERS build.
//   Phase L (plain http, fresh profile): the landing cycles all THREE
//     rotation variants; ?collage= pins land on the set; past-the-end
//     pin falls back to a set member.
//   Phase F (TLS front, production host, fresh profile): door → signup →
//     server select → Watcher founding → shell → Cradle → Game Hall.
// House discipline: NO fuser, no shared-port kills — the TLS front is
// claimed only when 443 is free and its identity is verified against
// this tree's chunks before a single tap. Ports/profile are this crew's.
// Run: cd site && bun flow-check/prod-merge-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { connect } from "node:net";
import { get } from "node:https";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-prod-merge/", import.meta.url).pathname;
const PORT = 4593;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-chi.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "watchers-beta", WORLD_NAME: "The Shattered Academies", RACE_LOCK: "watchers", WORLD_TAGLINE: "The Watchers debug world — the beta test bed. This world belongs to the Fallen Teachers, and only Watcher colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE_L = "/home/hatch/workspace/.flow-profile-prodmerge-land";
const PROFILE_F = "/home/hatch/workspace/.flow-profile-prodmerge";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[prod-merge] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[prod-merge] waitFor TIMEOUT: ${label}`);
  return null;
}

// ---------- build (watchers env, vite dist for the local drive) ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE_L, { recursive: true, force: true });
await rm(PROFILE_F, { recursive: true, force: true });
console.log("[prod-merge] building merged tree (vite, watchers env)…");
execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let tlsProc = null;
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc?.kill("SIGKILL"); } catch {} });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/api/health`); up = r.ok; } catch { await sleep(1000); } }
if (!up) { console.error("[prod-merge] dist server never came up"); process.exit(2); }
const health = await (await fetch(`${LOCAL_BASE}/api/health`)).json();
check("local-health-watchers", health.worldId === "watchers-beta" && health.raceLock === "watchers", JSON.stringify(health));

// ---------- browser helpers ----------
let page = null;
async function openBrowser(profile, opts) {
  const { proc, wsUrl } = await launchChrome(profile, opts);
  process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} });
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  await emulate(page, { width: W, height: H, dpr: 1 });
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
    if (msg.method === "Page.javascriptDialogOpening") {
      exceptions.push(`NATIVE DIALOG (${msg.params.type})`);
      page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    }
  });
  return proc;
}
const bodyText = () => evaluate(page, `document.body ? document.body.innerText : ""`);
const T = async (x, y) => { try { await tap(page, x, y); } catch { await sleep(1200); await tap(page, x, y); } };
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
async function dismissLangGate() {
  const gate = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="lang-continue"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`).catch(() => null);
  if (gate) { await T(gate.x, gate.y); await sleep(2200); }
  return !!gate;
}
const variantOf = () => evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-collage"]'); return el ? el.getAttribute('data-variant') : null; })()`).catch(() => null);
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

// ---------- Phase L: landing rotation (plain http) ----------
const procL = await openBrowser(PROFILE_L, {});
const seenOrder = [];
for (let visit = 1; visit <= 3; visit++) {
  await page.send("Page.navigate", { url: `${LOCAL_BASE}/` });
  await sleep(3200);
  await dismissLangGate();
  const v = await variantOf();
  seenOrder.push(v);
  await shot(`landing-visit${visit}`);
  console.log(`[prod-merge] visit ${visit} variant=${v}`);
}
check("rotation-cycles-three", seenOrder.every(Boolean) && new Set(seenOrder).size === 3, `visits: ${seenOrder.join(" -> ")}`);
const pinSet = [];
for (const n of [1, 2, 3]) {
  await page.send("Page.navigate", { url: `${LOCAL_BASE}/?collage=${n}` });
  await sleep(3000);
  await dismissLangGate();
  const v = await variantOf();
  pinSet.push(v);
  await shot(`landing-pin${n}`);
  console.log(`[prod-merge] pin ${n} variant=${v}`);
}
check("pins-cover-the-set", pinSet.every(Boolean) && new Set(pinSet).size === 3 && pinSet.every((v) => seenOrder.includes(v)), `pins: ${pinSet.join(", ")}`);
await page.send("Page.navigate", { url: `${LOCAL_BASE}/?collage=4` });
await sleep(3000);
await dismissLangGate();
const vPast = await variantOf();
check("past-the-end-falls-back", !!vPast && seenOrder.includes(vPast), `?collage=4 -> ${vPast}`);
try { procL.kill("SIGKILL"); } catch {}

// ---------- Phase F: door → founding → Cradle → Hall (TLS front) ----------
const portFree = (p) => new Promise((res) => { const s = connect(p, "127.0.0.1"); s.once("connect", () => { s.destroy(); res(false); }); s.once("error", () => res(true)); });
async function fetchFront(path) {
  return await new Promise((resolve, reject) => {
    const req = get({ host: "127.0.0.1", port: 443, path, servername: WORLD_HOST, headers: { Host: WORLD_HOST }, rejectUnauthorized: false, timeout: 8000 }, (r) => {
      let b = ""; r.on("data", (d) => (b += d)); r.on("end", () => resolve(b));
    });
    req.on("error", reject); req.on("timeout", () => req.destroy(new Error("front timeout")));
  });
}
const chunkOf = (h) => (h.match(/\/assets\/[A-Za-z0-9_-]+\.js/) || [""])[0];
let frontMine = false;
{
  // Wait for 443 to free (a sibling crew's front is never killed).
  for (let i = 0; i < 48 && !(await portFree(443)); i++) await sleep(5000);
  if (await portFree(443)) {
    tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
    tlsProc.stderr.on("data", (d) => process.stderr.write(d));
    await sleep(900);
    if (tlsProc.exitCode !== null) tlsProc = null;
  }
  if (tlsProc) {
    try {
      const mine = await (await fetch(`${LOCAL_BASE}/`)).text();
      const front = await fetchFront("/");
      frontMine = !!chunkOf(mine) && chunkOf(mine) === chunkOf(front);
      console.log(`[prod-merge] front identity: mine ${chunkOf(mine)} vs front ${chunkOf(front)} -> ${frontMine}`);
    } catch (e) { console.log("[prod-merge] front identity check errored:", String(e).slice(0, 120)); }
  }
}
check("tls-front-is-this-tree", frontMine, tlsProc ? "identity verified" : "443 never freed / front never stood");

if (frontMine) {
  const procF = await openBrowser(PROFILE_F, { worldHost: WORLD_HOST });
  // ----- the door: landing -> enter -> /play -----
  await page.send("Page.navigate", { url: `${BASE}/` });
  await sleep(3500);
  await dismissLangGate();
  const doorVariant = await variantOf();
  await shot("door-landing");
  check("door-landing-stands", !!doorVariant, `variant=${doorVariant}`);
  let authUp = null;
  const cta = await findBtn(/Enter|Begin|Play/i).catch(() => null);
  if (cta && !cta.disabled) { await T(cta.x, cta.y); }
  else { const col = await byTestId("landing-collage").catch(() => null); if (col) await T(col.x, col.y); }
  for (let i = 0; i < 12 && !authUp; i++) {
    const skip = await findBtn(/Skip/i).catch(() => null);
    if (skip && !skip.disabled) { await T(skip.x, skip.y); await sleep(1500); }
    const t = await bodyText().catch(() => "");
    if (/Create an account|Create Account|Log In/i.test(t || "")) authUp = t;
    else await sleep(1500);
  }
  if (!authUp) {
    console.log("[prod-merge] door tap road did not reach auth — navigating to /play directly (fallback, recorded)");
    await page.send("Page.navigate", { url: `${BASE}/play` });
    authUp = await waitFor(async () => { const t = await bodyText().catch(() => ""); return /Create an account|Create Account|Log In/i.test(t || "") ? t : null; }, 45000, "auth surface");
  }
  check("door-reaches-auth", !!authUp);

  // ----- signup -----
  const ACCOUNT = "MrgF" + String(Date.now()).slice(-6);
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Mrg!CrewPass1");
    await sleep(900);
    stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
  }
  check("signup-inputs-stick", stuck);
  let formGone = false;
  for (let attempt = 0; attempt < 4 && !formGone; attempt++) {
    const b = await findBtn(/Create Account/i).catch(() => null);
    if (b) await T(b.x, b.y);
    const t0 = Date.now();
    while (Date.now() - t0 < 25000 && !formGone) {
      const t = await bodyText().catch(() => "");
      if (!/Create an account/i.test(t || "")) formGone = true;
      else await sleep(1000);
    }
  }
  check("signup-submitted", formGone, `account ${ACCOUNT}`);

  // ----- server select (pick the Watchers world point) -----
  const planetPoints = () => evaluate(page, `(() => {
    const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
  })()`);
  const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
  const starMapUp = await waitFor(async () => (await planetPoints().catch(() => null))?.length ? true : null, 45000, "in-play star map");
  check("server-select-map", !!starMapUp);
  if (starMapUp) {
    const pts0 = await planetPoints().catch(() => []);
    console.log("[prod-merge] map points:", (pts0 || []).map((p) => p.id).join(", "));
    const stablePick = async () => {
      let prev = null;
      for (let i = 0; i < 20; i++) {
        const pts = await planetPoints().catch(() => null);
        const cur = pts && pts.length ? (pts.find((p) => /watch/i.test(p.id)) || null) : null;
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
      await T(pick.x, pick.y);
      let present = false;
      for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
      if (!present) continue;
      const sheetBtn = await findBtn(/Claim Colony Here/i).catch(() => null);
      if (sheetBtn) { await T(sheetBtn.x, sheetBtn.y); picked = true; }
    }
    check("server-selected-watchers", picked);
  }

  // ----- founding (Watchers race lock) -----
  const foundingUp = await waitFor(async () => { const t = await bodyText().catch(() => ""); return /Choose Your Legend|FOUNDING A COLONY/i.test(t || "") ? t : null; }, 60000, "founding screen");
  check("founding-screen", !!foundingUp);
  for (let i = 0; i < 6; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await T(got.x, got.y);
    await sleep(900);
  }
  const race = await findBtn(/watcher/i).catch(() => null);
  if (race) { await T(race.x, race.y); await sleep(800); }
  check("founding-race-watcher-offered", !!race, race?.text || "no watcher race button");
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Merge Cradle");
  await sleep(500);
  const foundBtn = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i).catch(() => null);
  check("founding-button", !!foundBtn && !foundBtn.disabled, foundBtn?.text || "none");
  if (foundBtn) await T(foundBtn.x, foundBtn.y);
  const hasBottomNav = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
  const shellUp = await waitFor(() => hasBottomNav(), 90000, "game shell");
  check("founded-shell", !!shellUp, `account ${ACCOUNT}`);
  await shot("founded-shell");

  // ----- leave the standing guided battle, enter the Cradle -----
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
  await leaveStandingBattle();
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1800);
  const cradleText = await bodyText().catch(() => "");
  check("cradle-surface", /Cradle|Colony/i.test(cradleText || ""), (cradleText || "").replace(/\s+/g, " ").slice(0, 120));
  await shot("cradle");

  // ----- the Game Hall -----
  const hallDoor = await hitScrolled("game-hall-door").catch(() => null);
  check("hall-door-present", !!hallDoor);
  if (hallDoor && !hallDoor.covered) await T(hallDoor.x, hallDoor.y);
  const hall = await waitFor(() => byTestId("game-hall"), 30000, "game hall");
  check("hall-opens", !!hall);
  if (hall) {
    const w1 = await byTestId("hall-week-1").catch(() => null);
    const w12 = await byTestId("hall-week-12").catch(() => null);
    check("hall-board-stands", !!w1 && !!w12, `w1=${!!w1} w12=${!!w12}`);
    await shot("game-hall");
  }
  try { procF.kill("SIGKILL"); } catch {}
}

check("zero-exceptions", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
const failed = results.filter((r) => !r.ok);
console.log(`\n[prod-merge] ===== ${results.length - failed.length}/${results.length} PASS · exceptions=${exceptions.length} =====`);
for (const e of exceptions.slice(0, 10)) console.log(`[prod-merge] EXC: ${e}`);
process.exit(failed.length ? 1 : 0);
