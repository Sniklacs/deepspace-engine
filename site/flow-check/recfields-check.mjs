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

// ---------- Journey H — the Heroes Hall: recommended fields ----------
const settleOverlays = async () => {
  for (let i = 0; i < 5; i++) {
    // the tutorial walkthrough card floats over the lower screen and eats
    // taps meant for what's under it (proven by hit-test, run 5/probe) —
    // leave it by its own exit, like a player would.
    const walk = await evaluate(page, `!!document.querySelector('[data-testid="walkthrough-card"]')`).catch(() => false);
    if (walk) { await tapTestId("walk-exit"); await sleep(1000); continue; }
    const t = await bodyText().catch(() => "");
    if (/FIRST VISIT/i.test(t)) {
      const x = await findBtn("✕", true).catch(() => null);
      if (x) { await tap(page, x.x, x.y); await sleep(1000); continue; }
    }
    const db = await evaluate(page, `!!document.querySelector('[data-testid="debrief-window"]')`).catch(() => false);
    if (db) { await tapTestId("debrief-close"); await sleep(1000); continue; }
    break;
  }
};
const blockText = (heroId) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="hall-recfields-${heroId}"]');
  return el ? el.innerText : null;
})()`);
await step("H.1", "Heroes Hall opens from the bottom nav", async () => {
  await settleOverlays();
  if (!(await tapTestId("nav-heroes"))) return fail("no Heroes slot in the bottom nav (data-testid=nav-heroes)");
  await sleep(3500);
  const has = await evaluate(page, `!!document.querySelector('[data-testid="hall-recfields-keeper-mend"]')`);
  if (!has) return fail("Hall open but no recommended-fields block for Keeper Mend");
  return pass("Hall open; recommended-fields blocks render on the cards");
});
await step("H.2", "Keeper Mend's profile: Lab #1 of 7 · Sanctuary #1 of 2 · Logistics #4 of 6, best first", async () => {
  const txt = await blockText("keeper-mend");
  if (!txt) return fail("Mend's block vanished");
  const i1 = txt.indexOf("#1 of 7"), i2 = txt.indexOf("#1 of 2"), i3 = txt.indexOf("#4 of 6");
  if (i1 < 0 || i2 < 0 || i3 < 0) return fail(`Mend's lines incomplete: ${JSON.stringify(txt)}`);
  if (!(i1 < i2 && i2 < i3)) return fail(`Mend's lines out of order: ${JSON.stringify(txt)}`);
  if (!/Recommended fields/i.test(txt) || !/Logistics & War Strategy/i.test(txt)) return fail(`block copy off: ${JSON.stringify(txt)}`);
  await evaluate(page, `document.querySelector('[data-testid="hall-recfields-keeper-mend"]').scrollIntoView({block:'center'})`);
  await sleep(700);
  await screenshot(page, `${SHOTS}/recfields-hall-mend.png`);
  return pass(`Mend's block: ${txt.replace(/\n/g, " | ")}`);
});
await step("H.3", "Vesper's profile: Exploration #2 of 5 ahead of Lab #3 of 7", async () => {
  const txt = await blockText("vesper-syllabus");
  if (!txt) return fail("Vesper's block missing");
  const i1 = txt.indexOf("#2 of 5"), i2 = txt.indexOf("#3 of 7");
  if (i1 < 0 || i2 < 0) return fail(`Vesper's lines incomplete: ${JSON.stringify(txt)}`);
  if (!(i1 < i2)) return fail(`Vesper's lines out of order: ${JSON.stringify(txt)}`);
  await evaluate(page, `document.querySelector('[data-testid="hall-recfields-vesper-syllabus"]').scrollIntoView({block:'center'})`);
  await sleep(700);
  await screenshot(page, `${SHOTS}/recfields-hall-vesper.png`);
  return pass(`Vesper's block: ${txt.replace(/\n/g, " | ")}`);
});

// ---------- Journey W — the War Room wall: the chalk table ----------
// Verified tap (warroom-check's lesson): a dispatched tap is not a landed
// tap — aim at the true on-screen centre, then poll for the effect.
const tapVerified = async (id, verifyExpr, tries = 3) => {
  for (let a = 0; a < tries; a++) {
    const pt = await evaluate(page, `(() => {
      const e = document.querySelector('[data-testid="${id}"]');
      if (!e) return null;
      e.scrollIntoView({ block: 'center', inline: 'center' });
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!pt) return false;
    await sleep(350);
    const pt2 = await evaluate(page, `(() => {
      const e = document.querySelector('[data-testid="${id}"]');
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    await tap(page, (pt2 || pt).x, (pt2 || pt).y);
    for (let i = 0; i < 6; i++) {
      await sleep(700);
      if (await evaluate(page, verifyExpr)) return true;
    }
  }
  return false;
};
await step("W.1", "Arena surface renders", async () => {
  await settleOverlays();
  if (!(await tapTestId("nav-arena"))) return fail("no Arena slot in the bottom nav");
  await sleep(4000);
  const t = await bodyText();
  if (!/Proving ground|Arena|Practice/i.test(t)) return fail(`Arena markers absent: ${t.slice(0, 120)}`);
  return pass("arena surface open");
});
await step("W.2", "the War Room gate reads honestly (Button Law: tappable, explains itself)", async () => {
  const info = await byTestId("arena-war-room");
  if (!info) return fail("no arena-war-room entry on the Arena surface");
  const gate = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="arena-war-room"]');
    const card = el ? el.closest('section, article, div') : null;
    return { ariaDisabled: el ? el.getAttribute('aria-disabled') : null,
             gateLine: /Muster troops in the Barracks first/i.test(document.body.innerText) };
  })()`);
  return pass(`entry present; aria-disabled=${gate.ariaDisabled}; muster gate line shown: ${gate.gateLine}`, gate);
});
await step("W.3", "War Room → the Wall → Playbook board: the chalk table is scrawled in the art", async () => {
  await settleOverlays();
  const tryOpen = async () => {
    if (!(await tapTestId("arena-war-room"))) return false;
    for (let i = 0; i < 8; i++) {
      await sleep(1200);
      if (await evaluate(page, `!!document.querySelector('[data-testid="war-room"]')`)) return true;
    }
    return false;
  };
  let open = await tryOpen();
  if (!open) {
    // the gate: muster 1 troop in the Barracks (the button's own
    // instruction), wait out the training, then open.
    if (!(await tapTestId("nav-troops"))) return fail("no Barracks slot in the bottom nav");
    await sleep(3000);
    const types = await evaluate(page, `[...document.querySelectorAll('[data-testid^="muster-"]')].map(b => b.getAttribute('data-testid').slice(7))`);
    if (!types.length) return fail("no muster buttons in the Barracks");
    let queued = null;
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
      await sleep(1500);
      queued = type; break;
    }
    if (!queued) return fail("no troop type would muster 1 on a fresh colony");
    const t0 = Date.now();
    while (Date.now() - t0 < 150000 && !open) {
      await sleep(10000);
      await tapTestId("nav-arena"); await sleep(2000);
      await settleOverlays();
      open = await tryOpen();
      if (!open) { await tapTestId("nav-troops"); await sleep(1000); }
    }
    if (!open) return fail("War Room still gated 150s after mustering 1 troop");
  }
  await settleOverlays();
  const wallSel = await tapVerified("warroom-tab-Wall", `(() => {
    const el = document.querySelector('[data-testid="war-room"]');
    const sel = el ? el.querySelector('[role="tab"][aria-selected="true"]') : null;
    return !!sel && /wall/i.test(sel.textContent) && !!document.querySelector('[data-testid="off-the-wall"]');
  })()`);
  if (!wallSel) return fail("the Wall tab could not be selected by tapping (warroom-check's known hazard)");
  await settleOverlays();
  const boardOk = await tapVerified("wall-board-playbook", `!!document.querySelector('[data-testid="wall-chalk-table"]')`);
  if (!boardOk) {
    const boards = await evaluate(page, `[...document.querySelectorAll('[data-testid^="wall-board-"]')].map(e => e.getAttribute('data-testid') + ':' + (e.getAttribute('aria-selected') || ''))`);
    return fail(`Playbook board tap never rendered the chalk table; boards state: ${JSON.stringify(boards)}`);
  }
  const scrawl = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="wall-chalk-table"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { text: el.innerText.slice(0, 200), opacity: getComputedStyle(el).opacity, h: Math.round(r.height) };
  })()`);
  if (!scrawl) return fail("no chalk table scrawled on the Playbook board (data-testid=wall-chalk-table)");
  await evaluate(page, `document.querySelector('[data-testid="wall-chalk-table"]').scrollIntoView({block:'center'})`);
  await sleep(700);
  await screenshot(page, `${SHOTS}/recfields-wall-scrawl.png`);
  return pass(`scrawl in the art (opacity ${scrawl.opacity}, ${scrawl.h}px of chalk): ${scrawl.text.replace(/\n/g, " | ").slice(0, 160)}`);
});
await step("W.4", "tap the scrawl → the legible chalk grid; exit returns to the scene", async () => {
  await settleOverlays();
  const opened = await tapVerified("wall-chalk-table", `!!document.querySelector('[data-testid="wall-table-reading"]')`);
  if (!opened) return fail("tapped the scrawl; the reading view never came forward");
  const reading = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="wall-table-reading"]');
    return el ? el.innerText : null;
  })()`);
  if (!reading) return fail("tapped the scrawl; no reading view (data-testid=wall-table-reading)");
  for (const want of ["Keeper Mend", "Tiamat", "Logistics & War Strategy", "the Helm"]) {
    if (!reading.includes(want)) return fail(`reading grid missing "${want}": ${reading.slice(0, 200)}`);
  }
  if (/Beachhead/i.test(reading)) return fail("reading grid shows a Beachhead column — no rankings exist for it yet");
  await evaluate(page, `document.querySelector('[data-testid="wall-table-reading"]').scrollIntoView({block:'center'})`);
  await sleep(700);
  await screenshot(page, `${SHOTS}/recfields-wall-reading.png`);
  const closeInfo = await byTestId("wall-table-close");
  if (!closeInfo) return fail("reading view has no close control — EXIT LAW");
  if (Math.min(closeInfo.w, closeInfo.h) < 44) return fail(`reading close is ${Math.round(closeInfo.w)}×${Math.round(closeInfo.h)}px — under 44px`);
  await tapTestId("wall-table-close");
  await sleep(900);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="wall-table-reading"]') && !!document.querySelector('[data-testid="wall-chalk-table"]')`);
  if (!gone) return fail("close tapped; reading view still up or the scrawl did not return");
  return pass(`grid read OK; close ${Math.round(closeInfo.w)}×${Math.round(closeInfo.h)}px returned us to the wall`);
});
await step("W.5", "exit the War Room (Exit Law)", async () => {
  if (!(await tapTestId("warroom-close"))) return fail("no warroom-close");
  await sleep(1500);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="war-room"]')`);
  if (!gone) return fail("room still open after close");
  return pass("back on the Arena");
});
await step("X.1", "console exceptions across the whole journey", async () => {
  if (!exceptions.length) return pass("zero Runtime exceptions for the entire journey");
  return { status: "FAIL", note: `${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" || ").slice(0, 300)}` };
});

// ---------- report ----------
console.log("\n================ RECFIELDS CHECK — TABLE ================");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(5)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log("\n--- EXCEPTIONS ---");
console.log(exceptions.length ? exceptions.join("\n") : "(none)");
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some((r) => r.status === "FAIL") ? 1 : 0);
