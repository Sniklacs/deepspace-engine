// TARGETED CHECK — FLOATING WINDOWS NEVER SPAWN OVER THE BOTTOM NAV
// (owner 2026-10-24, the chase ordered after the turret crew's harness
// find: on a fresh account at desktop width the Daily Debrief window
// lands ON the bottom nav's centre — elementFromPoint at nav-troops
// returns the debrief window, so a stranger's first nav taps hit the
// window until they find and close it).
//
// Driven on a fresh account against a locally served build of THIS
// tree, at BOTH sizes (run it twice):
//   bun flow-check/debrief-nav-check.mjs                              → 1280×800
//   FLOW_WIDTH=390 FLOW_HEIGHT=844 FLOW_PROFILE=/home/hatch/workspace/.flow-profile-navfix-phone bun flow-check/debrief-nav-check.mjs
//
//   · the FIRST VISIT tutorial card (when it stands after founding)
//     must float clear of the nav band, not on it;
//   · the Debrief offer rises — and while it stands:
//       - elementFromPoint at EVERY bottom-nav slot's centre returns
//         the nav itself (or its child), never the window;
//       - the window's scrim AND panel end above the nav band;
//       - a REAL tap on nav-troops, then nav-arena, switches the
//         surface WITHOUT closing the Debrief first — and the window
//         is still standing afterwards;
//   · the window still opens, reads, minimizes to its bar, restores;
//   · a header drag moves it, and after close + re-summon by the 📋
//     chip the dragged offset is still where the player left it
//     (Window Law: position remembered).
//   · 0 JS exceptions across the whole run.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4527);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-navfix";
const W = Number(process.env.FLOW_WIDTH || 1280), H = Number(process.env.FLOW_HEIGHT || 800);
const TAG = W >= 640 ? "desktop" : "phone";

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
    try { await screenshot(page, `${SHOTS}/navfix-fail-${TAG}-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const notVerified = (note) => ({ status: "NOT VERIFIED", note });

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
    text: (el.textContent || '').trim().slice(0, 90), disabled: !!el.disabled };
})()`);
const hasTestId = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`);
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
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

/** Mouse drag — the sheet header drag is pointer-capture based
 *  (use-sheet-mobility); drive it with real mouse events. */
const mouseDrag = async (x1, y1, x2, y2, steps = 14) => {
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x1, y: y1, button: "left", clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps, button: "left" });
    await sleep(30);
  }
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x2, y: y2, button: "left", clickCount: 1 });
};

/** The nav band: the fixed bottom nav's own rect. */
const navRect = () => evaluate(page, `(() => {
  const nav = document.querySelector('[data-testid="bottom-nav"]');
  if (!nav) return null;
  const r = nav.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
})()`);

/** elementFromPoint at every nav slot's centre: the hit must be the
 *  nav button itself or something inside the nav — never a floater. */
const navHitProbe = () => evaluate(page, `(() => {
  const nav = document.querySelector('[data-testid="bottom-nav"]');
  if (!nav) return null;
  const out = [];
  for (const b of [...nav.querySelectorAll('button[data-tab]')]) {
    b.scrollIntoView({ inline: 'center', block: 'nearest' });
    const r = b.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    if (cx < 0 || cx > innerWidth || cy < 0 || cy > innerHeight) { out.push({ tab: b.getAttribute('data-tab'), offscreen: true }); continue; }
    const hit = document.elementFromPoint(cx, cy);
    out.push({
      tab: b.getAttribute('data-tab'), cx: Math.round(cx), cy: Math.round(cy),
      inNav: !!(hit && nav.contains(hit)),
      hitTestId: hit ? (hit.getAttribute('data-testid') || hit.tagName) : null,
    });
  }
  return out;
})()`);

/** The debrief overlay + panel rects vs the nav band. */
const debriefGeom = () => evaluate(page, `(() => {
  const w = document.querySelector('[data-testid="debrief-window"]');
  if (!w) return null;
  const panel = w.querySelector(':scope > div');
  const wr = w.getBoundingClientRect();
  const pr = panel ? panel.getBoundingClientRect() : null;
  const nav = document.querySelector('[data-testid="bottom-nav"]');
  const nr = nav ? nav.getBoundingClientRect() : null;
  return {
    scrimBottom: wr.bottom, scrimTop: wr.top,
    panel: pr ? { top: pr.top, bottom: pr.bottom, left: pr.left, right: pr.right, h: pr.height } : null,
    minimized: panel ? panel.hasAttribute('data-minimized') : null,
    navTop: nr ? nr.top : null,
  };
})()`);

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[navfix] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[navfix] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[navfix] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[navfix] ${TAG} ${W}×${H} · shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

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
const ACCOUNT = "NavCrew" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "NavCrew Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — the tutorial card floats clear of the nav ----
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
await step("1.1", "the FIRST VISIT tutorial card floats clear of the nav band", async () => {
  await sleep(1500);
  const g = await evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="tutorial-card-float"], [data-testid="walkthrough-card-float"]');
    const nav = document.querySelector('[data-testid="bottom-nav"]');
    if (!card || !nav) return null;
    const cr = card.getBoundingClientRect();
    const nr = nav.getBoundingClientRect();
    return { cardBottom: cr.bottom, cardTop: cr.top, navTop: nr.top };
  })()`);
  if (!g) return notVerified("no tutorial/walkthrough card standing after founding on this run");
  if (g.cardBottom > g.navTop + 1) return fail(`the card's bottom (${Math.round(g.cardBottom)}) sits inside the nav band (nav top ${Math.round(g.navTop)})`);
  return pass(`card bottom ${Math.round(g.cardBottom)} clears nav top ${Math.round(g.navTop)}`);
});

// ---------- Journey 2 — the Debrief stands clear of the nav -----------
await step("2.1", "the Debrief offer rises on first arrival", async () => {
  await dismissCard();
  for (let i = 0; i < 5; i++) {
    if (await hasTestId("debrief-window")) break;
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y);
    await sleep(900);
  }
  if (!(await waitForTestId("debrief-window", 30000))) return fail("debrief window never rose on first arrival");
  await dismissCard(); // a card may have re-stood over it; the window stays
  if (!(await hasTestId("debrief-window"))) return fail("debrief window vanished while clearing the card");
  const get = await byTestId("debrief-get");
  if (!get) return fail("the offer phase is not standing (no Get debriefed door)");
  return pass("offer standing");
});
await step("2.2", "elementFromPoint at every nav slot centre returns the nav", async () => {
  const hits = await navHitProbe();
  if (!hits || !hits.length) return fail("no nav slots probed");
  const bad = hits.filter((s) => !s.offscreen && !s.inNav);
  if (bad.length) return fail(`slots covered: ${bad.map((s) => `${s.tab}→${s.hitTestId}`).join(", ")}`);
  const live = hits.filter((s) => !s.offscreen);
  return pass(`${live.length} slots probed, every centre hits the nav itself`);
});
await step("2.3", "the window's scrim and panel end above the nav band", async () => {
  const g = await debriefGeom();
  if (!g || !g.panel || g.navTop == null) return fail("geometry unreadable");
  if (g.scrimBottom > g.navTop + 1) return fail(`scrim bottom ${Math.round(g.scrimBottom)} covers the nav band (top ${Math.round(g.navTop)})`);
  if (g.panel.bottom > g.navTop + 1) return fail(`panel bottom ${Math.round(g.panel.bottom)} sits in the nav band (top ${Math.round(g.navTop)})`);
  await screenshot(page, `${SHOTS}/navfix-${TAG}-debrief-clear.png`);
  return pass(`scrim bottom ${Math.round(g.scrimBottom)}, panel bottom ${Math.round(g.panel.bottom)}, nav top ${Math.round(g.navTop)}`);
});
const tapNavSlot = async (tab) => {
  const el = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="nav-${tab}"]');
    if (!b) return null;
    b.scrollIntoView({ inline: 'center', block: 'nearest' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const currentTab = () => evaluate(page, `document.querySelector('[data-testid="bottom-nav"] button[aria-current="page"]')?.getAttribute('data-tab') || null`);
await step("2.4", "a real tap on nav-troops lands — surface changes, Debrief still standing", async () => {
  if (!(await tapNavSlot("troops"))) return fail("nav-troops button not found");
  await sleep(2200);
  const tab = await currentTab();
  if (tab !== "troops") return fail(`tap did not land: current tab is ${tab}`);
  if (!(await hasTestId("debrief-window"))) return fail("the Debrief closed when the surface changed — it must stand");
  return pass("troops surface up, Debrief untouched");
});
await step("2.5", "a real tap on nav-arena lands too", async () => {
  if (!(await tapNavSlot("arena"))) return fail("nav-arena button not found");
  await sleep(2200);
  const tab = await currentTab();
  if (tab !== "arena") return fail(`tap did not land: current tab is ${tab}`);
  if (!(await hasTestId("debrief-window"))) return fail("the Debrief closed when the surface changed");
  return pass("arena surface up, Debrief untouched");
});

// ---------- Journey 3 — the window still lives its Window Law life ----
// The nav taps in Journey 2 were first visits (Barracks, Arena), so
// the game's teacher may be standing in the corner by now — it layers
// above the window BY DESIGN (the debrief-check header says the same).
// Clear it the way a player does — its own ✕ — before aiming at the
// window's chrome.
const clearTeacher = async () => {
  for (let i = 0; i < 4; i++) {
    if (!(await hasTestId("walkthrough-card-float").catch(() => false))) break;
    if (!(await tapTestId("walk-exit"))) break;
    await sleep(800);
  }
  await dismissCard();
};
await step("3.1", "minimize parks it to its bar; restore brings it back", async () => {
  await clearTeacher();
  if (!(await tapTestId("debrief-minimize"))) return fail("no minimize button");
  await sleep(700);
  let g = await debriefGeom();
  if (!g?.minimized) return fail("panel did not take its minimized state");
  if (await hasTestId("debrief-get")) return fail("content still standing while minimized");
  const restoreEl = await byTestId("debrief-restore");
  if (!restoreEl) return fail("no restore button on the bar");
  const hitDiag = await evaluate(page, `(() => {
    const hit = document.elementFromPoint(${restoreEl.x}, ${restoreEl.y});
    return hit ? (hit.getAttribute('data-testid') || hit.tagName) : 'none';
  })()`).catch(() => "diag failed");
  await tap(page, restoreEl.x, restoreEl.y);
  await sleep(700);
  g = await debriefGeom();
  if (g?.minimized) return fail(`panel still minimized after restore — restore centre (${Math.round(restoreEl.x)},${Math.round(restoreEl.y)}) hit=${hitDiag}`);
  if (!(await hasTestId("debrief-get"))) return fail("the offer did not come back on restore");
  return pass("minimize → bar → restore round-trip clean");
});
await step("3.2", "a header drag moves it — and the dragged place is remembered across close + re-summon", async () => {
  await clearTeacher();
  // Ride the house-proven road: Get debriefed → the review (the
  // offer-phase close races the re-offer judge with a stale record —
  // an app quirk this probe observed but does not adjudicate; the
  // review's close is the path debrief-check.mjs proves daily).
  if (!(await tapTestId("debrief-get"))) return fail("no Get debriefed door to enter the review");
  await sleep(2500);
  if (!(await hasTestId("debrief-close"))) return fail("the review never stood");
  const before = await debriefGeom();
  if (!before?.panel) return fail("panel unreadable before drag");
  // Grab the header by its title (left of the chrome buttons).
  const title = await evaluate(page, `(() => {
    const w = document.querySelector('[data-testid="debrief-window"]');
    const p = w ? w.querySelector(':scope > div p') : null;
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { x: r.x + 24, y: r.y + r.height / 2 };
  })()`);
  if (!title) return fail("no title to grab");
  // Pull up as far as the room honestly allows: the grab-strip clamp
  // (sheet-mobility) floors the panel top at −21px, so a tall review
  // panel centred in the stage may have less than a full pull above
  // it — ask for what exists, then require nearly all of it.
  const pull = Math.max(30, Math.min(90, Math.round(before.panel.top) + 19));
  await mouseDrag(title.x, title.y, title.x, title.y - pull, 14);
  await sleep(700);
  const after = await debriefGeom();
  if (!after?.panel) return fail("panel unreadable after drag");
  const moved = before.panel.top - after.panel.top;
  if (moved < pull - 12) return fail(`the drag barely moved the panel (top Δ ${Math.round(moved)}px of a ${pull}px pull)`);
  // Close (a Later) — the standing chip re-summons; the offset must hold.
  if (!(await tapTestId("debrief-close"))) return fail("no close button (Exit Law)");
  await sleep(1800);
  if (await hasTestId("debrief-window")) {
    const diag = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="debrief-close"]');
      if (!b) return 'no close button in DOM';
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return 'close at ' + Math.round(r.x) + ',' + Math.round(r.y) + ' hit=' + (hit ? (hit.getAttribute('data-testid') || hit.tagName) : 'none');
    })()`).catch(() => "diag failed");
    return fail(`window still standing after close — ${diag}`);
  }
  if (!(await waitForTestId("debrief-door", 10000))) return fail("the standing chip did not appear for the incomplete debrief");
  if (!(await tapTestId("debrief-door"))) return fail("could not tap the chip");
  await sleep(1500);
  const back = await debriefGeom();
  if (!back?.panel) return fail("the window did not re-summon from the chip");
  if (!(await hasTestId("debrief-close"))) return fail("the chip re-summoned something other than the review");
  const drift = Math.abs(back.panel.top - after.panel.top);
  if (drift > 8) return fail(`remembered position drifted: top ${Math.round(after.panel.top)} → ${Math.round(back.panel.top)} (Δ ${Math.round(drift)})`);
  await screenshot(page, `${SHOTS}/navfix-${TAG}-debrief-dragged.png`);
  return pass(`dragged up ${Math.round(moved)}px; re-summon restored the top within ${Math.round(drift)}px`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
const nvs = results.filter((r) => r.status === "NOT VERIFIED");
console.log(`\n[navfix] ${TAG}: ${results.length - fails.length - nvs.length} PASS · ${fails.length} FAIL · ${nvs.length} NOT VERIFIED · ${exceptions.length} JS exceptions`);
if (exceptions.length) console.log("[navfix] exceptions:", exceptions.slice(0, 4).join(" | "));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length || exceptions.length ? 1 : 0);
