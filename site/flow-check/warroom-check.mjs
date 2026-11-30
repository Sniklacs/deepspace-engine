// TARGETED CHECK — the War Room journey (owner question, Oct 21 2026:
// "where is my war room?"). One claim, driven end to end at phone size
// (390×844, touch) on a fresh profile against a locally served build of
// the current tree, house method (same boot as run.mjs): land as the
// standard test player → Arena tab → "🛡️ War Room" control → every tab
// → the Wall's actual content → exit (Exit Law) → console errors.
// Builds nothing in the game, fixes nothing. Screenshots in shots/.
// Run: cd site && bun flow-check/warroom-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4517);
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
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/warroom-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const manual = (note) => ({ status: "MANUAL", note });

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
async function waitFor(re, ms = 12000, label = "") {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (re.test(t)) return true;
    await sleep(600);
  }
  throw new Error(`timed out waiting for ${label || re}`);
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 60), disabled: !!el.disabled,
    title: el.getAttribute('title'), inView: r.top >= 0 && r.bottom <= ${H} && r.left >= 0 && r.right <= ${W},
    ariaSelected: el.getAttribute('aria-selected') };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};

// ---------- boot (house pattern, copied from run.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[wr] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[wr] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[wr] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
// Preflight (skill): health from the shell AND from inside the browser path.
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[wr] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const excCount = () => exceptions.length;

// ---------- Journey 0/1 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
let browserHealth = null;
try { browserHealth = await evaluate(page, `fetch('/api/health').then(r => r.json()).then(j => JSON.stringify(j).slice(0,200)).catch(e => 'ERR ' + e)`, true); } catch {}
console.log(`[wr] in-browser /api/health: ${browserHealth}`);
await step("0.1", "/play loads for a fresh player", async () => {
  const t = await bodyText();
  if (!firstReady) return fail(`page never rendered a known surface within 180s (body ${t.length} chars, ${exceptions.length} exceptions)`);
  if (/Create an account|Found a Colony|Choose Your Legend|FOUNDING A COLONY|Cradle/i.test(t)) return pass(`first paint ok; shell health serverBuild=${shellHealth?.serverBuild ?? "?"}, in-browser health ${browserHealth ? "ok" : "FAILED"}`);
  return fail(`unexpected first screen: ${t.slice(0, 120).replace(/\n/g, " ")}`);
});
const ACCOUNT = "FlowCrew" + String(Date.now()).slice(-6);
await step("0.2", "create account answers", async () => {
  const t = await bodyText();
  if (!/Create an account/i.test(t)) {
    if (t.length > 200 && /World|Colony|Cradle|FOUNDING|Choose Your Legend/i.test(t)) return pass("returning profile — already signed in");
    return fail("no sign-up form and no in-game markers");
  }
  const cont = await findBtn(/continue/i);
  if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
  await sleep(300);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button after filling the form");
  if (b.disabled) return fail("Create Account stayed disabled with both fields filled");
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
await step("0.3", "language picker: English + Continue advances", async () => {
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
await step("0.4", "enter → the Sealed System (server select) opens", async () => {
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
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
let chosenWorld = null;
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
  // House sequence (run.mjs 1.1→1.2): drag to spin first — the orbit
  // drifts, and a tap read stale misses a ~12px planet; the drag settles
  // the system, then the tap reads fresh points.
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const { drag } = await import("./lib.mjs");
  await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
  await sleep(1500);
  pts = await planetPts();
  if (!pts || !pts.length) return fail("hit-map gone after the spin");
  const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
  chosenWorld = pick.id;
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
  if (landed === "refused") return manual(`claim refused — ${chosenWorld} reported offline to the live health check; re-run when it reads up`);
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
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "FlowCrew Cradle");
  await sleep(500);
  const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
  if (!b) return fail("no Found The Cradle button");
  if (b.disabled) return fail("Found The Cradle disabled after race + name");
  await tap(page, b.x, b.y);
  let left = false;
  for (let i = 0; i < 20 && !left; i++) {
    await sleep(1500);
    left = !/FOUNDING A COLONY/i.test(await bodyText());
  }
  if (!left) return fail("still on the founding screen 30s after Found The Cradle");
  return pass("founded, in game");
});

// ---------- Journey W — the War Room ----------
let entryInfo = null;
await step("W.1", "Arena tab → Arena surface renders", async () => {
  // dismiss any first-visit walkthrough card standing over the shell
  for (let i = 0; i < 3; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await findBtn("✕", true).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
  if (!(await tapTestId("nav-arena"))) return fail("no Arena slot in the bottom nav (data-testid=nav-arena)");
  await sleep(4000);
  const t = await bodyText();
  if (!/Proving ground|Arena|Practice/i.test(t)) return fail(`Arena tab pressed; arena markers absent. Screen: ${t.slice(0, 120).replace(/\n/g, " ")}`);
  return pass("arena surface open");
});
await step("W.2", "the War Room entry control — label, place, state (fresh player)", async () => {
  // Measure BEFORE any scrolling: is it in view where the player lands?
  entryInfo = await byTestId("arena-war-room");
  if (!entryInfo) return fail("no element with data-testid=arena-war-room on the Arena surface");
  // scroll the arena surface top-ward like a player scanning, then measure again
  await evaluate(page, `window.scrollTo(0, 0)`);
  await sleep(600);
  const raw = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="arena-war-room"]');
    const r = el.getBoundingClientRect();
    // what section heading sits above it?
    let sec = el.closest('div');
    return { rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      inViewNow: r.top >= 0 && r.bottom <= ${H},
      context: (el.parentElement?.parentElement?.innerText || '').slice(0, 140).replace(/\\n/g, ' | ') };
  })()`);
  await screenshot(page, `${SHOTS}/warroom-arena.png`);
  entryInfo = { ...entryInfo, raw };
  const size = `${Math.round(entryInfo.w)}×${Math.round(entryInfo.h)}px`;
  if (entryInfo.disabled) return pass(`FOUND but DISABLED for a fresh player: "${entryInfo.text}" (${size}), title="${entryInfo.title}" — sits in the Proving ground card (${raw.context}); in view without scrolling: ${raw.inViewNow}`, entryInfo);
  return pass(`"${entryInfo.text}" (${size}, enabled) in the Proving ground card; in view without scrolling: ${raw.inViewNow}`, entryInfo);
});
let mustered = false;
await step("W.3", "if gated: Barracks muster (the button's own instruction) → roster ≥ 1", async () => {
  if (entryInfo && !entryInfo.disabled) return pass("entry already enabled — no muster needed");
  if (!(await tapTestId("nav-troops"))) return fail("no Barracks slot in the bottom nav");
  await sleep(3000);
  const types = await evaluate(page, `[...document.querySelectorAll('[data-testid^="muster-"]')].map(b => b.getAttribute('data-testid').slice(7))`);
  if (!types.length) return fail("no muster buttons (data-testid=muster-*) in the Barracks");
  let queuedType = null, lastHint = "";
  for (const type of types) {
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
    if (!set) continue;
    await sleep(400);
    if (!(await tapTestId(`muster-${type}`))) continue;
    await sleep(2000);
    const state = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="muster-${type}"]');
      const art = b ? b.closest('article') : null;
      const hint = art ? (art.querySelector('[role="status"]')?.textContent || '').trim() : '';
      return { btn: b ? b.textContent.trim() : '', hint };
    })()`);
    lastHint = state.hint || lastHint;
    if (/Training/i.test(state.btn) || /queue|training/i.test(state.hint)) { queuedType = type; break; }
    if (!state.hint) { queuedType = type; break; } // no refusal shown; cost line vanished = queued
  }
  await screenshot(page, `${SHOTS}/warroom-barracks.png`);
  if (!queuedType) return fail(`no troop type would muster 1 on a fresh colony (tried: ${types.join(", ")}; last refusal shown: "${lastHint}")`);
  // wait out the 30s/troop muster, then test the gate itself
  const t0 = Date.now();
  while (Date.now() - t0 < 120000 && !mustered) {
    await sleep(10000);
    await tapTestId("nav-arena"); await sleep(2500);
    const gate = await byTestId("arena-war-room");
    if (gate && !gate.disabled) { mustered = true; break; }
    await tapTestId("nav-troops"); await sleep(1000);
  }
  if (mustered) return pass(`mustered 1 ${queuedType} in the Barracks; the War Room entry is now ENABLED`);
  return fail(`muster of 1 ${queuedType} queued, but 120s later the War Room entry is still disabled`);
});
let defaultTab = null;
await step("W.4", "open the War Room → room renders (header, tabs, Deploy)", async () => {
  const before = excCount();
  if (!(await tapTestId("arena-war-room"))) return fail("War Room entry vanished from the Arena surface");
  await sleep(3500);
  const room = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="war-room"]');
    if (!el) return null;
    const sel = el.querySelector('[role="tab"][aria-selected="true"]');
    return { header: (el.querySelector('h2')?.textContent || '').trim(),
      tabs: [...el.querySelectorAll('[role="tab"]')].map(x => x.textContent.trim()),
      selected: sel ? sel.textContent.trim() : null,
      deployVisible: !!el.querySelector('[data-testid="warroom-deploy"]') };
  })()`);
  if (!room) return fail("tapped 🛡️ War Room; no [data-testid=war-room] dialog rendered");
  defaultTab = room.selected;
  await screenshot(page, `${SHOTS}/warroom-deploy.png`);
  const newExc = excCount() - before;
  return pass(`room open: header "${room.header}"; tabs [${room.tabs.join(" · ")}]; default tab "${room.selected}"; Deploy panel ${room.deployVisible ? "rendered" : "NOT rendered"}; ${newExc} new exceptions on open`, room);
});
const tabNotes = {};
let tabGeometry = null;
const tapTabTrue = async (name) => {
  // Tap the tab at its true on-screen centre — NO scrollIntoView: what a
  // player's finger can reach is the question under test.
  const pt = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="warroom-tab-${name}"]');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
const selectedTab = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="war-room"]');
  const sel = el ? el.querySelector('[role="tab"][aria-selected="true"]') : null;
  return sel ? sel.textContent.trim() : null;
})()`).catch(() => null);
await step("W.5", "every tab opens without error (Deploy/Playbook/Formations/Builder/Wall/Learn)", async () => {
  tabGeometry = await evaluate(page, `(() => {
    const room = document.querySelector('[data-testid="war-room"]');
    if (!room) return null;
    const list = room.querySelector('[role="tablist"]');
    const tabs = [...room.querySelectorAll('[role="tab"]')].map(b => {
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { name: b.textContent.trim(), x: Math.round(r.x), w: Math.round(r.width), right: Math.round(r.right),
        fullyInView: r.left >= 0 && r.right <= ${W}, hitIsTab: hit === b };
    });
    return { tablist: { clientW: list.clientWidth, scrollW: list.scrollWidth, overflowX: getComputedStyle(list).overflowX }, tabs };
  })()`);
  const tabs = ["Deploy", "Playbook", "Formations", "Builder", "Wall", "Learn"];
  const problems = [];
  for (const name of tabs) {
    const before = excCount();
    const okTap = await tapTabTrue(name);
    if (!okTap) { problems.push(`${name}: tab button missing`); continue; }
    await sleep(1800);
    let sel = await selectedTab();
    let viaSwipe = false;
    if (sel && !sel.toLowerCase().includes(name.toLowerCase().replace("wall", "wall")) && name !== "Deploy") {
      // not selected — try the player's other option: swipe the tab bar sideways
      const bar = await evaluate(page, `(() => { const l = document.querySelector('[data-testid="war-room"] [role="tablist"]'); const r = l.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; })()`).catch(() => null);
      if (bar) {
        const { drag } = await import("./lib.mjs");
        await drag(page, bar.x + bar.w * 0.8, bar.y, bar.x + bar.w * 0.2, bar.y);
        await sleep(800);
        await tapTabTrue(name);
        await sleep(1800);
        sel = await selectedTab();
        viaSwipe = true;
      }
    }
    const probe = await evaluate(page, `(() => {
      const el = document.querySelector('[data-testid="war-room"]');
      if (!el) return null;
      return { text: (el.innerText || '').slice(0, 300).replace(/\\n/g, ' | ') };
    })()`).catch(() => null);
    const newExc = excCount() - before;
    tabNotes[name] = { selected: sel, viaSwipe, ...(probe || {}), newExc };
    const want = name === "Wall" ? /wall/i : name === "Learn" ? /learn/i : new RegExp(name, "i");
    if (!probe) problems.push(`${name}: room vanished`);
    else if (!sel || !want.test(sel)) problems.push(`${name}: tap did not select it (selected="${sel}"${viaSwipe ? ", even after a tab-bar swipe" : ""})`);
    else if (newExc > 0) problems.push(`${name}: ${newExc} exception(s) on open`);
    if (name === "Wall") await screenshot(page, `${SHOTS}/warroom-wall.png`);
  }
  const geoNote = tabGeometry ? `tab bar: clientW ${tabGeometry.tablist.clientW} vs scrollW ${tabGeometry.tablist.scrollW} (overflow-x ${tabGeometry.tablist.overflowX}); tabs fully in view: ${tabGeometry.tabs.map((t) => `${t.name}=${t.fullyInView ? "yes" : `NO (x ${t.x}..${t.right})`}`).join(", ")}` : "geometry unavailable";
  if (problems.length) return fail(`${problems.join("; ")} — ${geoNote}`);
  return pass(`all six tabs selected and rendered, zero exceptions (default was "${defaultTab}"); ${geoNote}`);
});
let wallReport = null;
await step("W.6", "the Wall tab — what a player actually sees", async () => {
  await tapTabTrue("Wall");
  await sleep(2000);
  let sel = await selectedTab();
  if (!sel || !/wall/i.test(sel)) {
    // player's fallback: swipe the tab bar, tap again
    const bar = await evaluate(page, `(() => { const l = document.querySelector('[data-testid="war-room"] [role="tablist"]'); if (!l) return null; const r = l.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; })()`).catch(() => null);
    if (bar) {
      const { drag } = await import("./lib.mjs");
      await drag(page, bar.x + bar.w * 0.8, bar.y, bar.x + bar.w * 0.2, bar.y);
      await sleep(800);
      await tapTabTrue("Wall");
      await sleep(2000);
      sel = await selectedTab();
    }
  }
  if (!sel || !/wall/i.test(sel)) {
    await screenshot(page, `${SHOTS}/warroom-wall.png`);
    const g = tabGeometry ? tabGeometry.tabs.find((t) => /Wall/.test(t.name)) : null;
    return fail(`the Wall tab could not be selected by tapping at 390px (selected stays "${sel}"); Wall tab geometry: ${g ? `x ${g.x}..${g.right} of 390, fully in view: ${g.fullyInView}, elementFromPoint hits the tab itself: ${g.hitIsTab}` : "unmeasured"} — the Wall's content is UNREACHABLE on this surface, so there is nothing to describe`);
  }
  wallReport = await evaluate(page, `(() => {
    const room = document.querySelector('[data-testid="war-room"]');
    if (!room) return null;
    // the wall content = room minus header/tablist: take everything after the tablist
    const boards = [...room.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean);
    const text = (room.innerText || '');
    const lines = text.split('\\n').map(s => s.trim()).filter(Boolean);
    return { totalChars: text.length, lineCount: lines.length,
      buttons: boards.slice(0, 24), lines: lines.slice(0, 60) };
  })()`);
  if (!wallReport) return fail("room vanished before the Wall could be read");
  // open each Wall board in turn and count its entries
  const boardCounts = await evaluate(page, `(() => {
    const room = document.querySelector('[data-testid="war-room"]');
    const out = {};
    const cands = [...room.querySelectorAll('button')].filter(b => /The War|Playbook|Field Marks|Off The Wall|The Word/.test(b.textContent));
    out.boardButtons = cands.map(b => b.textContent.trim());
    return out;
  })()`);
  wallReport.boardButtons = boardCounts.boardButtons;
  for (const label of ["Playbook", "Field Marks", "Off The Wall", "The Word", "The War"]) {
    const b = await findBtn(new RegExp(label.replace(/ /g, "\\s"), "i"));
    if (b) {
      await tap(page, b.x, b.y);
      await sleep(1200);
      const c = await evaluate(page, `(() => {
        const room = document.querySelector('[data-testid="war-room"]');
        const lines = (room.innerText || '').split('\\n').map(s => s.trim()).filter(Boolean);
        return { lines: lines.length, sample: lines.slice(4, 10) };
      })()`).catch(() => null);
      if (c) (wallReport.boards ??= {})[label] = c;
    }
  }
  await tapTestId("warroom-tab-Wall"); // settle back on the default board view
  await sleep(800);
  return pass(`wall captured: ${wallReport.totalChars} chars, ${wallReport.lineCount} lines on the default board; boards offered: ${(wallReport.boardButtons || []).join(" · ")}`);
});
await step("W.7", "exit the War Room → back on the Arena (Exit Law)", async () => {
  const closeInfo = await byTestId("warroom-close");
  if (!closeInfo) return fail("no close control in the War Room header (data-testid=warroom-close) — EXIT LAW");
  if (Math.min(closeInfo.w, closeInfo.h) < 44) return fail(`close is ${Math.round(closeInfo.w)}×${Math.round(closeInfo.h)}px — under 44px`);
  await tapTestId("warroom-close");
  await sleep(2000);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="war-room"]')`);
  const t = await bodyText();
  if (!gone) return fail("tapped ✕ (Close war room) and the room is still open");
  if (!/Proving ground/i.test(t) || !(await byTestId("arena-war-room"))) return fail("room closed but the Arena surface (Proving ground card + War Room entry) is not what we returned to");
  return pass(`✕ ${Math.round(closeInfo.w)}×${Math.round(closeInfo.h)}px closed the room; player is back on the Arena, Proving ground card in front of them`);
});
await step("W.8", "console exceptions across the whole journey", async () => {
  const e418 = exceptions.filter((e) => /#418|error 418|Minified React error/i.test(e));
  if (!exceptions.length) return pass("zero Runtime exceptions for the entire journey");
  return { status: e418.length ? "FAIL" : "PASS", note: `${exceptions.length} exception(s) total, ${e418.length} React #418-class: ${exceptions.slice(0, 3).join(" || ").slice(0, 300)}` };
});

// ---------- report ----------
console.log("\n================ WAR ROOM CHECK — TABLE ================");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(5)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log("\n--- WALL TAB, AS THE PLAYER MEETS IT (default board) ---");
if (wallReport) {
  console.log(`boards: ${(wallReport.boardButtons || []).join(" · ")}`);
  console.log(`lines on default view: ${wallReport.lineCount}; total room text ${wallReport.totalChars} chars`);
  console.log(wallReport.lines.join("\n"));
  if (wallReport.boards) for (const [k, v] of Object.entries(wallReport.boards)) console.log(`board "${k}": ${v.lines} lines; sample: ${v.sample.join(" | ")}`);
}
console.log("\n--- TAB PROBES ---");
if (tabGeometry) console.log(`tab bar geometry: ${JSON.stringify(tabGeometry)}`);
for (const [k, v] of Object.entries(tabNotes)) console.log(`${k}: selected="${v.selected}" viaSwipe=${v.viaSwipe} exc=${v.newExc} :: ${(v.text || "").slice(0, 180)}`);
console.log("\n--- EXCEPTIONS ---");
console.log(exceptions.length ? exceptions.join("\n") : "(none)");
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some((r) => r.status === "FAIL") ? 1 : 0);
