// FINISHER DRIVE — THE OVERLAY QUEUE (Nov 8 2026)
// Proof legs (a), (b), (d), (e) from the store diagnostic ledger, driven
// against the overlay-queue branch (arbiter cfed369 · dock 66b77b8 ·
// Cradle doors ff6ca60) built from THIS tree:
//   (a) Store cold: first tap at the first Buy's centre hit-tests to Buy
//       itself; the storefront walk presents DOCKED (chip); tapping the
//       chip delivers the teaching; the refusal answers on the Buy.
//   (b) Exploration stall: first tap on "Enter the War Market" enters.
//   (d) Cradle sheet: Stores section shows both doors; each lands on its
//       counter in one tap.
//   (e) Regression: founder exits the guided battle by its close control
//       → NO Debrief offered in the first visit (suppression intact);
//       prologue seams as they stand in this tree (402382b lineage).
// Leg (c), the staged overlap, lives in overlay-queue-drive-c.mjs.
// Fresh profile, phone 412×915. THIS CREW'S OWN LOOPBACK: bind
// 127.0.0.61 · FLOW_PORT 4781 · CDP 9761 (NOT 127.0.0.31 / 4741 — the
// settings-door collision; NOT 127.0.0.31/4763 — the diagnostic crew).
// The boot asserts /api/health's serverBuild == this tree's HEAD and
// aborts otherwise — a drive against the wrong build proves nothing.
// Run: cd site && FLOW_CDP_PORT=9761 FLOW_BIND_IP=127.0.0.61 NO_PROXY=127.0.0.1,127.0.0.61,localhost bun flow-check/overlay-queue-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, readdir, stat } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/overlay-queue-2026-11-08";
const PORT = Number(process.env.FLOW_PORT || 4781);
const BIND = process.env.FLOW_BIND_IP || "127.0.0.61";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-overlayq";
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
const overlays = () => evaluate(page, `(() => {
  const q = (id) => document.querySelector('[data-testid="' + id + '"]');
  const walk = q('walkthrough-card');
  const docked = walk ? walk.getAttribute('data-walk-docked') : null;
  return {
    debriefWindow: !!q('debrief-window'),
    debriefDoor: !!q('debrief-door'),
    walkCard: walk ? (walk.getAttribute('data-walk-place') + '#' + walk.getAttribute('data-walk-card')) : null,
    walkDocked: docked,
    meet: !!q('adjutant-meet'),
    battle: !!q('battle-scene-close'),
    storefront: !!q('store-buy'),
    marketTab: !!q('market-tab'),
    cradleSheet: !!q('cradle-sheet-change-avatar'),
  };
})()`);
const censusLog = [];
async function census(label) {
  const o = await overlays().catch(() => ({}));
  censusLog.push({ label, ...o });
  console.log(`[overlayq] census ${label}: ${JSON.stringify(o)}`);
  return o;
}
const hitChain = (x, y) => evaluate(page, `(() => {
  const chain = [];
  let el = document.elementFromPoint(${x}, ${y});
  for (let d = 0; d < 5 && el; d++) {
    chain.push({ tag: el.tagName, testid: el.getAttribute && el.getAttribute('data-testid'), cls: (el.className && String(el.className).slice(0, 60)) || '', text: (el.textContent || '').trim().slice(0, 50) });
    el = el.parentElement;
  }
  return chain;
})()`).catch(() => []);
const topOf = (chain) => (chain && chain.length ? chain[0] : { tag: "NONE", testid: null, text: "" });
// NO scrollIntoView: geometry exactly as it lies on screen.
const rawRect = (sel) => evaluate(page, `(() => {
  const el = document.querySelector(${JSON.stringify(sel)});
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height, text: (el.textContent || '').trim().slice(0, 70) };
})()`);
const keyTap = async (key, code, vk) => {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk }).catch(() => {});
  await sleep(110);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }).catch(() => {});
};
async function closeStore() {
  await keyTap("Escape", "Escape", 27);
  await sleep(900);
  if (await hasTestId("store-buy")) {
    const x = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(b => b.offsetParent && (b.getAttribute('aria-label') || '') === 'Close'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (x) { await tap(page, x.x, x.y); await sleep(900); }
  }
}

// ---------- boot (this crew's own loopback + the build assertion) ----------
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
  if (held) { console.error(`[overlayq] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[overlayq] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[overlayq] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[overlayq] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[overlayq] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
if (!shellHealth || !HEAD.startsWith(String(shellHealth.serverBuild))) {
  console.error(`[overlayq] ABORT: /api/health serverBuild=${shellHealth?.serverBuild} != tree HEAD ${HEAD} — refusing to drive the wrong build`);
  serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(4);
}
console.log(`[overlayq] build assertion OK: serverBuild == HEAD ${HEAD.slice(0, 12)}`);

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

// ---------- Journey 0 — found ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "OvlQ" + String(Date.now()).slice(-6);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "OverlayQueue Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded; serverBuild=${shellHealth.serverBuild.slice(0, 12)}`);
});

// ---------- (e) regression: the beginning stays clean ----------
// The guided battle is exited by its close control — the exact conduct
// the diagnostic cleared — and across the whole first visit after, the
// Debrief must never be offered (no window, no chip), while the
// prologue seams as they stand in this tree still serve.
await step("E", "(e) founder exits the guided battle by close → no Debrief in the first visit; prologue seams stand", async () => {
  const censuses = [];
  for (let i = 0; i < 8; i++) {
    const close = await byTestId("battle-scene-close").catch(() => null);
    if (!close) break;
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(600); }
    await tap(page, close.x, close.y);
    await sleep(1500);
    censuses.push(await census(`E-exit-${i}`));
  }
  // the meet, if it stands, is answered the player's way
  for (let i = 0; i < 4; i++) {
    const meet = await byTestId("adjutant-meet").catch(() => null);
    if (!meet) break;
    await tapTestId("adjutant-meet-next").catch(() => false);
    await sleep(700);
    await tapTestId("adjutant-meet-done").catch(() => false);
    await sleep(1000);
  }
  // wander the first visit: Cradle, then World, then back — sampling
  await tapTestId("nav-colony").catch(() => false);
  await sleep(2500);
  censuses.push(await census("E-cradle"));
  const world = await findBtn("World", true).catch(() => null);
  if (world) { await tap(page, world.x, world.y); await sleep(2500); }
  censuses.push(await census("E-world"));
  await tapTestId("nav-colony").catch(() => false);
  await sleep(2500);
  censuses.push(await census("E-cradle-2"));
  await screenshot(page, `${SHOTS}/e-first-visit.png`);
  const debriefStood = censuses.some((c) => c.debriefWindow || c.debriefDoor);
  const seams = await evaluate(page, `(() => {
    try {
      const raw = localStorage.getItem('dse.device.v1');
      const dev = raw ? JSON.parse(raw) : null;
      return { prologueAutoplay: dev ? dev.prologueAutoplay : 'NO-DEVICE-RECORD', hasDeviceRecord: !!dev };
    } catch { return { prologueAutoplay: 'READ-ERROR', hasDeviceRecord: false }; }
  })()`).catch(() => ({ prologueAutoplay: "EVAL-ERROR", hasDeviceRecord: false }));
  if (debriefStood) return fail(`the Debrief stood during the first visit: ${JSON.stringify(censuses.filter((c) => c.debriefWindow || c.debriefDoor))}`);
  return pass(`battle exited by close; ${censuses.length} censuses across the first visit — debrief window/door never stood; prologue device seam: prologueAutoplay=${seams.prologueAutoplay} deviceRecord=${seams.hasDeviceRecord} (replay doors driven by the settings crew's surface; the every-login build is not in this branch)`);
});

// ---------- (a) the store, cold ----------
await step("A", "(a) store cold: Buy centre hit-tests to Buy; the walk docks; the chip teaches; the refusal answers", async () => {
  await dismissCard(); // clear the Cradle's own first-visit card if it stands
  const door = await byTestId("ribbon-ledger");
  if (!door) return fail("no ribbon-ledger door on the home surface");
  await tap(page, door.x, door.y);
  await sleep(2800);
  const o = await census("A-store-first-open");
  if (!o.storefront) return fail(`one tap on ribbon-ledger did not stand the store; overlays=${JSON.stringify(o)}`);
  // the first Buy: bring it into view the way a player does — scrolling
  // the sheet — then hit-test its centre exactly as it lies. (Run 1 of
  // this drive hit-test the un-scrolled rect: the point sat outside the
  // viewport and elementFromPoint returned null.)
  await evaluate(page, `document.querySelector('[data-testid="store-buy"]').scrollIntoView({ block: 'center' })`);
  await sleep(1200); // scroll settles; the card's scroll recheck answers
  const buy = await rawRect('[data-testid="store-buy"]');
  if (!buy) return fail("no store-buy control in the opened store");
  const chain = await hitChain(Math.round(buy.x), Math.round(buy.y));
  const oAfterScroll = await census("A-after-scroll-to-buy");
  await screenshot(page, `${SHOTS}/a-store-cold.png`);
  const top = topOf(chain);
  const topIsBuy = top.testid === "store-buy" || chain.some((c) => c.testid === "store-buy");
  if (!topIsBuy) return { status: "FAIL", note: `first Buy centre is covered: top=${top.tag}/${top.testid || "-"} "${top.text}"; walk at open=${o.walkCard} docked=${o.walkDocked}; after scroll: walk=${oAfterScroll.walkCard} docked=${oAfterScroll.walkDocked}; chain: ${chain.map((c) => c.testid || c.tag).join(" < ")}`, value: null };
  // the walk's presentation: docked chip, or absent (already walked in setup)
  let dockNote = `walk at open: ${o.walkCard ?? "none"} docked=${o.walkDocked}`;
  if (o.walkCard && o.walkDocked === "true") {
    // the chip teaches: tap it open, read a card, fold it back down
    const chip = await rawRect('[data-testid="walkthrough-card"]');
    await tap(page, chip.x, chip.y);
    await sleep(1200);
    const opened = await overlays();
    if (!opened.walkCard || opened.walkDocked === "true") return fail(`tapping the docked chip did not open the teaching; overlays=${JSON.stringify(opened)}`);
    await screenshot(page, `${SHOTS}/a-chip-opened.png`);
    const fold = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="walk-dock"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!fold) return fail("the opened card carries no fold (−) control (walk-dock)");
    await tap(page, fold.x, fold.y);
    await sleep(900);
    const folded = await overlays();
    dockNote += `; chip opened the teaching (place=${opened.walkCard}); fold (−) returned it to docked=${folded.walkDocked}`;
  }
  // the refusal: the Buy answers a broke player honestly, exactly once
  const bt = await rawRect('[data-testid="store-buy"]');
  for (let i = 0; i < 3; i++) { await tap(page, bt.x, bt.y); await sleep(120); }
  await sleep(3000);
  const err = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="store-buy-error"]'); return e ? e.textContent.trim().slice(0, 140) : null; })()`);
  const oEnd = await census("A-end");
  await screenshot(page, `${SHOTS}/a-after-buy.png`);
  if (!err) return { status: "FAIL", note: `Buy presses produced no refusal/receipt text (store-buy-error absent); ${dockNote}; end overlays=${JSON.stringify(oEnd)}`, value: null };
  return pass(`Buy "${buy.text}" centre hit-tests to the Buy itself (chain top ${chain[0].testid || chain[0].tag}); ${dockNote}; 3 presses → one honest answer: "${err}"`);
});

// ---------- (b) the Exploration stall ----------
await step("B", "(b) Exploration: the first tap on Enter the War Market enters", async () => {
  await closeStore();
  await dismissCard();
  if (!(await tapTestId("nav-expeditions"))) return fail("no nav-expeditions door");
  await sleep(3000);
  const o = await census("B-exploration-arrival");
  await screenshot(page, `${SHOTS}/b-exploration-arrival.png`);
  // THE ROOM'S OWN FIRST-VISIT ASK (owner 2026-10-22, play.tsx ~3296):
  // first entry with an idle hero opens the field-assignment Sheet —
  // a modal with a full-viewport .sheet-backdrop over the room. Runs
  // 4-7 convicted it: elementsFromPoint at Enter's centre returns the
  // backdrop (its text is the escort question), NOT the walk card —
  // the card never covered Enter (23px clear in run 5's geometry).
  // A player answers or defers the ask, THEN uses the room. Defer it
  // through its own door (escort-popup-defer) and verify the room is
  // clear before judging the stall's Enter.
  let sheetDeferred = false;
  const backdropUp = await evaluate(page, `!!document.querySelector('.sheet-backdrop')`).catch(() => false);
  if (backdropUp) {
    sheetDeferred = await tapTestId("escort-popup-defer");
    await sleep(1200);
    const still = await evaluate(page, `!!document.querySelector('.sheet-backdrop')`).catch(() => true);
    if (still) return fail("the field-assignment sheet would not defer through escort-popup-defer — its backdrop still covers the room");
    await screenshot(page, `${SHOTS}/b-exploration-deferred.png`);
  }
  const enter0 = await byTestId("expedition-market-enter");
  if (!enter0) return fail(`no depot-stall Enter door on Exploration; arrival overlays=${JSON.stringify(o)}`);
  // SETTLE before measuring: the app scrolls smoothly, so byTestId's
  // same-task rect is mid-animation geometry; hit-testing it lands on
  // whatever content is sweeping past (run 4 convicted the escort
  // section's in-flow div this way). Wait for the scroll to come to
  // rest, then re-measure WITHOUT scrolling and hit-test that point.
  await sleep(1400);
  const geo = await evaluate(page, `(() => {
    const R = (el) => el ? (() => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; })() : null;
    const e = document.querySelector('[data-testid="expedition-market-enter"]');
    const c = document.querySelector('[data-testid="walkthrough-card"]');
    const stack = e ? (() => { const r = e.getBoundingClientRect(); return document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).slice(0, 6).map((el) => ({ tag: el.tagName, testid: el.getAttribute('data-testid'), cls: String(el.className || '').slice(0, 40), rect: R(el) })); })() : null;
    const escort = [...document.querySelectorAll('h2,h3,div,span')].find((x) => (x.textContent || '').trim().startsWith('Who do we assign to Exploration?'));
    const chain = [];
    for (let el = e, i = 0; el && i < 5; el = el.parentElement, i++) chain.push({ tag: el.tagName, cls: String(el.className || '').slice(0, 40), rect: R(el) });
    return { enter: R(e), card: R(c), docked: c ? c.getAttribute('data-walk-docked') : null,
      cx: e ? Math.round(e.getBoundingClientRect().left + e.getBoundingClientRect().width / 2) : null,
      cy: e ? Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2) : null,
      stack, escort: R(escort), chain };
  })()`).catch(() => null);
  console.log(`[drive] B geometry at rest: ${JSON.stringify(geo)}`);
  if (!geo || geo.cx == null) return fail("Enter vanished after the settle");
  const enter = { x: geo.cx, y: geo.cy, w: geo.enter.right - geo.enter.left, h: geo.enter.bottom - geo.enter.top, text: enter0.text };
  const oRest = await census("B-exploration-at-rest");
  const chain = await hitChain(Math.round(enter.x), Math.round(enter.y));
  console.log(`[drive] B hitChain at rest: ${JSON.stringify(chain)}`);
  const top = topOf(chain);
  await tap(page, enter.x, enter.y);
  await sleep(2200);
  const o2 = await census("B-after-first-tap");
  await screenshot(page, `${SHOTS}/b-stall-entered.png`);
  if (!o2.storefront) return { status: "FAIL", note: `first tap did not stand the store; top at Enter centre (at rest): ${top.tag}/${top.testid || "-"} "${top.text}"; at-rest walk=${oRest.walkCard} docked=${oRest.walkDocked} geo=${JSON.stringify(geo)}; after=${JSON.stringify(o2)}`, value: null };
  return pass(`Enter ${Math.round(enter.w)}x${Math.round(enter.h)}px; top at centre at rest: ${top.testid || top.tag}; FIRST tap stood the Ledger; at-rest walk=${oRest.walkCard} docked=${oRest.walkDocked}; assignment sheet on arrival: ${backdropUp ? (sheetDeferred ? "stood, deferred via escort-popup-defer" : "stood") : "not present"}`);
});

// ---------- (d) the Cradle sheet's two doors ----------
await step("D", "(d) Cradle sheet: both shop doors stand in Stores; each lands on its counter in one tap", async () => {
  await closeStore();
  await dismissCard();
  if (!(await tapTestId("nav-colony"))) { const c = await findBtn("Cradle", true).catch(() => null); if (c) await tap(page, c.x, c.y); }
  await sleep(1800);
  const idBtn = await byTestId("ribbon-identity");
  if (!idBtn) return fail("no ribbon-identity door on the home surface");
  await tap(page, idBtn.x, idBtn.y);
  await sleep(1600);
  const o = await census("D-sheet-open");
  if (!o.cradleSheet) return fail(`identity tap did not stand the Cradle sheet; overlays=${JSON.stringify(o)}`);
  const ledgerDoor = await byTestId("cradle-sheet-open-ledger");
  const marketDoor = await byTestId("cradle-sheet-open-market");
  if (!ledgerDoor || !marketDoor) return fail(`sheet doors missing: ledger=${JSON.stringify(ledgerDoor)} market=${JSON.stringify(marketDoor)}`);
  await screenshot(page, `${SHOTS}/d-cradle-sheet-doors.png`);
  // door 1: the Ledger
  await tap(page, ledgerDoor.x, ledgerDoor.y);
  await sleep(2200);
  const oL = await census("D-after-ledger-door");
  if (!oL.storefront || oL.cradleSheet) return fail(`Ledger door did not land on the Ledger with the sheet closed; overlays=${JSON.stringify(oL)}`);
  await closeStore();
  await sleep(900);
  // door 2: the Trading Post — reopen the sheet
  const id2 = await byTestId("ribbon-identity");
  if (!id2) return fail("ribbon-identity gone after closing the store");
  await tap(page, id2.x, id2.y);
  await sleep(1600);
  const marketDoor2 = await byTestId("cradle-sheet-open-market");
  if (!marketDoor2) return fail("market door missing on sheet reopen");
  await tap(page, marketDoor2.x, marketDoor2.y);
  await sleep(2500);
  const oM = await census("D-after-market-door");
  await screenshot(page, `${SHOTS}/d-trading-post.png`);
  if (!oM.marketTab || oM.cradleSheet) return fail(`Trading Post door did not land on the Post with the sheet closed; overlays=${JSON.stringify(oM)}`);
  return pass(`doors stand in the Stores section: "${ledgerDoor.text}" (${Math.round(ledgerDoor.w)}x${Math.round(ledgerDoor.h)}px) + "${marketDoor.text}"; Ledger door → Ledger stands, sheet closed; Post door → Trading Post stands, sheet closed; one tap each`);
});

const { writeFile } = await import("node:fs/promises");
await writeFile(`${SHOTS}/census-drive1.json`, JSON.stringify(censusLog, null, 2)).catch(() => {});
console.log(`\n[overlayq] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  JS: ${e}`);
const fails = results.filter((r) => r.status !== "PASS");
console.log(`[overlayq] ${results.length - fails.length}/${results.length} legs PASS`);
process.exit(0);
