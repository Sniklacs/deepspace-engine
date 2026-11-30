// TARGETED CHECK — FORGE NESTED SCROLLERS (sibling look at the Exploration
// WorkshopShelf conviction, a1b6709). ForgeViews.tsx carries the same pattern
// twice: a rack list in a `max-h-[55vh] overflow-y-auto overscroll-contain`
// box — (1) the Forge room's own rack (testid forge-racks, inside the Cradle's
// Forge SHEET), (2) the Armory's ForgedRack (testid armory-forged, in the
// Armory page flow). The rack cap is 48 pieces and one piece card stands
// ~160px, so ~3 pieces already overflow the 464px window — this drive seeds
// 12 pieces and measures, at phone size (390×844, real touch):
//
//   · the box's own metrics (clientHeight vs scrollHeight, card height,
//     computed overscroll-behavior);
//   · ESCAPE UP — rack parked at its top, drags DOWN starting on the rack:
//     does the HOST scroll (sheet body / window) answer?
//   · ESCAPE DOWN — rack parked at its bottom, drags UP: does the host
//     answer, and does the content BELOW the rack (the building tier card)
//     come into reach?
//   · TAP REACH — hit-tests on a melt button inside the rack and on the
//     tier card below it.
//
// A surface is CONVICTED when its host does not move across the escape
// drags at either edge. A surface whose box never overflows is cleared on
// its measurements. Run: cd site && bun flow-check/forge-scroller-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4545);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-forgescroller";
const W = 390, H = 844;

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
    try { await screenshot(page, `${SHOTS}/forgescroll-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const hasTestId = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`);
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
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
};
const dismissAssignSheet = async () => {
  const has = await evaluate(page, `!!document.querySelector('[data-testid="escort-popup-defer"]')`).catch(() => false);
  if (has) {
    const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="escort-popup-defer"]'); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (pt) { await tap(page, pt.x, pt.y); await sleep(1000); }
  }
};

// ---------- the rack probe ----------
// One measurement of everything this audit turns on, for a rack panel:
// the nested box (when it exists and overflows), the piece card height,
// the HOST scroll (nearest scrollable ancestor — sheet body or window),
// and what stands below the rack.
const rackProbe = (testid, belowTestid) => evaluate(page, `(() => {
  const panel = document.querySelector('[data-testid="${testid}"]');
  if (!panel) return { panel: null };
  const pr = panel.getBoundingClientRect();
  const sc = [...panel.querySelectorAll('div')].find(d => {
    const cs = getComputedStyle(d);
    return (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && d.scrollHeight > d.clientHeight + 4;
  });
  let rack = null;
  if (sc) {
    const r = sc.getBoundingClientRect();
    const cs = getComputedStyle(sc);
    rack = { top: r.top, bottom: r.bottom, cx: r.x + r.width / 2, cy: r.y + r.height / 2,
      scrollTop: sc.scrollTop, scrollHeight: sc.scrollHeight, clientHeight: sc.clientHeight,
      overscrollY: cs.overscrollBehaviorY, overflowY: cs.overflowY,
      cards: sc.children.length, cardH: sc.children[0] ? Math.round(sc.children[0].getBoundingClientRect().height) : null };
  }
  let host = null, el = panel.parentElement;
  while (el && el !== document.body && el !== document.documentElement) {
    const cs = getComputedStyle(el);
    if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) {
      host = { kind: String(el.className || el.tagName).slice(0, 60), scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
      break;
    }
    el = el.parentElement;
  }
  let below = null;
  const b = document.querySelector('[data-testid="${belowTestid}"]');
  if (b) { const r = b.getBoundingClientRect(); below = { top: r.top, bottom: r.bottom }; }
  // A melt button only counts if it is VISIBLE inside the rack's own
  // window (the box clips the rest — a clipped button's layout rect can
  // sit inside the page viewport while the eye sees another card there).
  const clip = sc ? sc.getBoundingClientRect() : pr;
  let meltHit = null;
  for (const melt of panel.querySelectorAll('[data-testid="forge-melt"]')) {
    const r = melt.getBoundingClientRect();
    if (r.top >= clip.top + 2 && r.bottom <= clip.bottom - 2 && r.bottom > 0 && r.top < ${H}) {
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      meltHit = hit ? (hit.closest('[data-testid="forge-melt"]') ? "melt button owns its centre" : "COVERED by " + hit.tagName + ' "' + (hit.textContent || "").trim().slice(0, 30) + '"') : "none";
      break;
    }
  }
  return { panel: { top: pr.top, bottom: pr.bottom, h: Math.round(pr.height) }, rack, host,
    winY: window.scrollY, below, meltHit };
})()`);
const hostY = (p) => (p.host ? p.host.scrollTop : p.winY);
const rackPoint = (p) => p.rack
  ? { x: p.rack.cx, y: Math.max(90, Math.min(H - 130, p.rack.cy)) }
  : { x: W / 2, y: Math.max(90, Math.min(H - 130, (Math.max(p.panel.top, 0) + Math.min(p.panel.bottom, H)) / 2)) };
// AIM RULE (learned the hard way, 2026-10-24): in this emulated Chrome a
// touch drag that STARTS on a <button> never becomes a scroll — the
// panel's visible centre lands exactly on a card's melt button, and four
// "frozen host" readings were that artifact, not the product (the D.2
// grid: header / card text / edge drags all scroll freely). A player's
// thumb lands on card bodies; aim there: first point in the panel's
// visible band whose hit chain holds no button or link.
const aimPoint = (testid) => evaluate(page, `(() => {
  const panel = document.querySelector('[data-testid="${testid}"]');
  if (!panel) return null;
  const pr = panel.getBoundingClientRect();
  const x = Math.round(pr.x + pr.width / 2);
  const top = Math.max(pr.top, 8), bot = Math.min(pr.bottom, ${H} - 8);
  for (let y = top + 24; y < bot - 8; y += 16) {
    const el = document.elementFromPoint(x, y);
    if (el && panel.contains(el) && !el.closest('button') && !el.closest('a')) return { x, y: Math.round(y) };
  }
  return null;
})()`);
const dragDownFrom = async (x, y, dy = 260) => { await drag(page, x, y, x, y + dy); await sleep(300); };
const dragUpFrom = async (x, y, dy = 260) => { await drag(page, x, y, x, y - dy); await sleep(300); };
const bringPanelToView = async (testid) => {
  await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (el) el.scrollIntoView({ block: 'start' }); })()`);
  await sleep(1200);
};
const rackToTop = async (testid, below) => {
  for (let i = 0; i < 18; i++) {
    const p = await rackProbe(testid, below);
    if (!p.rack || p.rack.scrollTop <= 0) return p;
    const pt = rackPoint(p);
    await dragDownFrom(pt.x, pt.y, 240);
  }
  return rackProbe(testid, below);
};
const rackToBottom = async (testid, below) => {
  for (let i = 0; i < 22; i++) {
    const p = await rackProbe(testid, below);
    if (!p.rack || p.rack.scrollTop >= p.rack.scrollHeight - p.rack.clientHeight - 2) return p;
    const pt = rackPoint(p);
    await dragUpFrom(pt.x, pt.y, 240);
  }
  return rackProbe(testid, below);
};
// THE ESCAPE TESTS — drags that start ON the rack's own surface, rack
// parked at the named edge; a free surface's HOST answers with scroll.
const escapeUp = async (testid, below) => {
  await dismissCard();
  const top = await rackToTop(testid, below);
  if (!top.panel) throw new Error(`escape-up ran with no ${testid} panel — wrong surface`);
  const pt = top.rack ? rackPoint(top) : (await aimPoint(testid)) || rackPoint(top);
  const y0 = hostY(top);
  for (let i = 0; i < 4; i++) await dragDownFrom(pt.x, pt.y, 260);
  const p1 = await rackProbe(testid, below);
  return { moved: y0 - hostY(p1), y0, y1: hostY(p1), rack: top.rack };
};
const escapeDown = async (testid, below) => {
  await dismissCard();
  const bot = await rackToBottom(testid, below);
  if (!bot.panel) throw new Error(`escape-down ran with no ${testid} panel — wrong surface`);
  const pt = bot.rack ? rackPoint(bot) : (await aimPoint(testid)) || rackPoint(bot);
  const y0 = hostY(bot);
  for (let i = 0; i < 3; i++) await dragUpFrom(pt.x, pt.y, 260);
  const p1 = await rackProbe(testid, below);
  return { moved: hostY(p1) - y0, y0, y1: hostY(p1), rack: bot.rack, below: p1.below };
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const { connect } = await import("node:net");
const portHeld = () => new Promise((resolve) => {
  const s = connect(443, "127.0.0.1");
  s.once("connect", () => { s.destroy(); resolve(true); });
  s.once("error", () => resolve(false));
});
const fetchFrontHtml = () => new Promise((resolve) => {
  import("node:https").then(({ get }) => {
    const req = get({ host: "127.0.0.1", port: 443, path: "/play", servername: WORLD_HOST, headers: { Host: WORLD_HOST }, rejectUnauthorized: false, timeout: 8000 }, (res) => {
      let body = "";
      res.on("data", (d) => { body += d; if (body.length > 400000) req.destroy(); });
      res.on("end", () => resolve(body));
    });
    req.on("error", () => resolve(""));
    req.on("timeout", () => { req.destroy(); resolve(""); });
  }).catch(() => resolve(""));
});
const assetSet = (html) => [...new Set([...html.matchAll(/\/assets\/[\w.-]+\.js/g)].map((m) => m[0]))].sort().join(",");
let tlsProc = null;
{
  const t0 = Date.now();
  while ((await portHeld()) && Date.now() - t0 < 50 * 60 * 1000) {
    console.log("[fg] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (!(await portHeld())) {
    tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
      { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
    tlsProc.stderr.on("data", (d) => process.stderr.write(d));
    await sleep(1000);
    if (tlsProc.exitCode !== null) { console.log("[fg] first front claim lost the bind race — will re-claim after the build"); tlsProc = null; }
  }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[fg] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
let serverProc = null;
const spawnServer = () => {
  serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
    { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
};
const waitUp = async (tries = 60) => {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(`${LOCAL_BASE}/play`); if (r.status < 500) return true; } catch { await sleep(1000); }
  }
  return false;
};
spawnServer();
if (!(await waitUp())) { console.error("[fg] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const claimFront = async (localAssets, minutes = 35) => {
  const deadline = Date.now() + minutes * 60 * 1000;
  while (Date.now() < deadline) {
    if (!tlsProc || tlsProc.exitCode !== null) {
      if (await portHeld()) { await sleep(15000); continue; }
      tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
        { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
      tlsProc.stderr.on("data", (d) => process.stderr.write(d));
      await sleep(1500);
      if (tlsProc.exitCode !== null) { tlsProc = null; await sleep(5000); continue; }
    }
    const frontAssets = assetSet(await fetchFrontHtml());
    if (frontAssets && frontAssets === localAssets) return true;
    console.log("[fg] front identity mismatch (foreign tree on 443?) — releasing and re-claiming…");
    try { tlsProc.kill("SIGKILL"); } catch {}
    tlsProc = null;
    await sleep(5000);
  }
  return false;
};
const ensureStack = async () => {
  let ok = false;
  try { const r = await fetch(`${LOCAL_BASE}/api/health`); ok = r.ok; } catch {}
  if (!ok) {
    console.log(`[fg] my dist server on ${PORT} is down — respawning it (data dir persists)`);
    try { serverProc?.kill("SIGKILL"); } catch {}
    spawnServer();
    if (!(await waitUp())) throw new Error("dist server respawn never came up");
  }
  const localAssets = assetSet(await (await fetch(`${LOCAL_BASE}/play`)).text());
  const frontAssets = assetSet(await fetchFrontHtml());
  if (!frontAssets || frontAssets !== localAssets) {
    console.log("[fg] front lost or foreign — re-claiming before continuing…");
    try { tlsProc?.kill("SIGKILL"); } catch {}
    tlsProc = null;
    if (!(await claimFront(localAssets, 20))) throw new Error("could not re-claim a verified TLS front");
    console.log("[fg] stack re-verified mid-run");
  }
};
{
  const localAssets = assetSet(await (await fetch(`${LOCAL_BASE}/play`)).text());
  if (!(await claimFront(localAssets))) { console.error("[fg] could not claim a verified TLS front — lab failure, not a product verdict"); serverProc.kill("SIGKILL"); process.exit(2); }
  console.log("[fg] TLS front verified: the emulated host serves THIS tree's build");
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[fg] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

const ACCOUNT = "ForgeCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const GOOD_PW = "Fl0w!CrewPass";
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readJson = async (p) => JSON.parse(await readFile(p, "utf-8"));
const seedSave = async (mutate) => {
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief();
  await dismissCard();
};

// ---------- Founding ----------
await ensureStack();
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "fresh account signs up and founds a colony", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(5000);
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  // The Sealed System map registers its planets a beat after first paint
  // and they DRIFT at ~4px/s (faster after a spin — the exploration
  // script's decorative spin drag is dropped here): poll for the planets,
  // then tap-with-verify — fresh points, tap, and the inspect panel
  // ("Claim Colony Here") must actually open, else re-read and re-tap.
  // (Two stall-outs at exactly this seam under box load drove this shape;
  // a stage-dump debug run of the same steps passed twice.)
  let claimed = false;
  for (let attempt = 0; attempt < 6 && !claimed; attempt++) {
    let pts = null;
    for (let i = 0; i < 10 && (!pts || !pts.length); i++) { pts = await planetPts().catch(() => null); if (!pts || !pts.length) await sleep(2500); }
    if (!pts || !pts.length) break;
    const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
    await tap(page, pick.x, pick.y);
    await sleep(2200);
    let claim = null;
    for (let i = 0; i < 5 && !claim; i++) { claim = await findBtn("Claim Colony Here", true).catch(() => null) || await findBtn(/Claim Colony/i).catch(() => null); if (!claim) await sleep(1500); }
    if (!claim) continue;
    await tap(page, claim.x, claim.y);
    await sleep(2500);
    const t2 = await bodyText().catch(() => "");
    claimed = /FOUNDING A COLONY|Choose Your Legend/i.test(t2);
  }
  if (!claimed && !/FOUNDING A COLONY|Choose Your Legend/i.test(await bodyText().catch(() => ""))) {
    const dump = await evaluate(page, `(() => { const c = document.querySelector('canvas'); return { url: location.href, planets: c && c.__planets ? [...c.__planets.keys()] : null, canvasCount: document.querySelectorAll('canvas').length }; })()`).catch(() => null);
    console.log("[fg] STALL DUMP:", JSON.stringify(dump), "| body:", (await bodyText().catch(() => "")).slice(0, 240).replace(/\n/g, " | "));
    try { await screenshot(page, `${SHOTS}/forgescroll-map-stall.png`); } catch {}
    return fail("star map: the Draconians inspect panel / Claim Colony Here never landed after 6 tap attempts");
  }
  t = await bodyText();
  for (let i = 0; i < 6 && !/FOUNDING A COLONY|Choose Your Legend/i.test(t) && !(await inGame().catch(() => false)); i++) { await sleep(2500); t = await bodyText(); }
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await tap(page, race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Forge Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  const mine = await readJson(savePath).catch(() => null);
  if (!mine?.activeGameId) return fail(`account save not found at ${savePath} — the browser was served a FOREIGN tree (lab contention), not this build`);
  await dismissDebrief();
  await dismissCard();
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

await step("0.2", "seed: a working forge — 12 forged pieces on the racks, warplate stocked", async () => {
  const GRADES = ["makeshift", "patterned", "tempered", "masterworked", "prewar"];
  const mkItem = (i) => ({
    id: `fg-seed-${i}`, kind: "assault", recipeId: "r1", family: "frontline",
    name: `Seeded Blade ${String(i).padStart(2, "0")}`, grade: GRADES[i % 5],
    stats: { power: 10 + i, precision: 5, guard: 2, logistics: 1 },
    power: 12 + i, ceilingAtRoll: 20, floorAtRoll: 1,
    warplateSpent: 4, suppliesSpent: 10, embersSpent: 0,
    ownerId: "seed", ownerName: "Colony", location: "cradle", locationSince: 0,
    equippedBy: null,
    provenance: { rolledAt: 1000 + i, gameId: null, race: "draconians", seq: i },
  });
  await seedSave((st) => {
    st.forgeItems = Array.from({ length: 12 }, (_, i) => mkItem(i + 1));
    st.resources.warplate = 25;
    st.resources.supplies = 50000;
  });
  return pass("save seeded (12 forged pieces, warplate 25, supplies 50,000) and page reloaded");
});

// ---------- Journey F — the Forge room's rack, inside the Cradle sheet ----------
await step("F.1", "open the Forge sheet from the Cradle — the rack's own metrics", async () => {
  await ensureStack();
  await dismissCard();
  await dismissAssignSheet();
  // Home first: the Forge door lives on the Cradle tab. (The door is a
  // RowButton — its textContent carries title + sub + chip, so an exact
  // "The Forge" match can never hit; match the title as a pattern.)
  const home = await findBtn("Cradle", true).catch(() => null);
  if (home) { await tap(page, home.x, home.y); await sleep(2500); await dismissCard(); }
  let door = null;
  for (let i = 0; i < 10 && !door; i++) {
    // The Cradle landing is the hall scene: its building button reads
    // simply "Forge". The ForgeDoor RowButton ("The Forge") is the
    // fallback shape on the colony page proper.
    door = await findBtn("Forge", true).catch(() => null) || await findBtn(/The Forge/).catch(() => null);
    if (!door) { await dismissDebrief(); await dismissCard(); await sleep(2000); }
  }
  if (!door) {
    const btns = await evaluate(page, `[...document.querySelectorAll('button')].filter(x => x.offsetParent).map(x => x.textContent.trim().slice(0, 34)).slice(0, 24)`).catch(() => []);
    return fail(`no 'The Forge' door on the Cradle after 20s of polling; buttons seen: ${JSON.stringify(btns)}`);
  }
  await tap(page, door.x, door.y);
  await sleep(3000);
  if (!(await hasTestId("forge-racks"))) return fail("Forge sheet opened but the racks panel never rendered");
  const p = await rackProbe("forge-racks", "tier-card-forge");
  const geo = await evaluate(page, `(() => {
    const sp = document.querySelector('.sheet-panel');
    const sr = sp ? sp.getBoundingClientRect() : null;
    return { sheet: sr ? { top: Math.round(sr.top), bottom: Math.round(sr.bottom), h: Math.round(sr.height) } : null,
      bodyOverflow: getComputedStyle(document.body).overflow, docScrollY: Math.round(window.scrollY) };
  })()`);
  console.log("[fg] F.1 geometry:", JSON.stringify({ probe: p, sheet: geo }));
  try { await screenshot(page, `${SHOTS}/forgescroll-forge-sheet.png`); } catch {}
  if (!p.rack) return pass(`racks panel stands ${p.panel.h}px tall and NO nested scroller overflows — the box never fills (panel top=${Math.round(p.panel.top)}); host=${p.host ? p.host.kind : "window"}`);
  return pass(`nested box: ${Math.round(p.rack.clientHeight)}px window over ${Math.round(p.rack.scrollHeight)}px of pieces (${p.rack.cards} cards × ~${p.rack.cardH}px), overflow-y=${p.rack.overflowY}, overscroll-behavior-y=${p.rack.overscrollY}; host=${p.host ? p.host.kind + " (scrollTop " + Math.round(p.host.scrollTop) + "/" + Math.round(p.host.scrollHeight) + ")" : "NONE — window scrollY=" + Math.round(p.winY)}`);
});
await step("F.2", "ESCAPE UP (Forge sheet): rack at its top, drags on the rack — the sheet must answer", async () => {
  await bringPanelToView("forge-racks");
  const r = await escapeUp("forge-racks", "tier-card-forge");
  if (r.moved >= 150) return pass(`host answered: ${Math.round(r.y0)} → ${Math.round(r.y1)} (${Math.round(r.moved)}px) from drags on the rack at its top${r.rack ? "" : " — no nested box; the rack stands in the sheet's own flow"}`);
  return fail(`host did NOT move: ${Math.round(r.y0)} → ${Math.round(r.y1)} across 4 drags starting on the rack${r.rack ? ` (box at its top, overscroll-behavior-y=${r.rack.overscrollY})` : " (no nested box — the host itself refuses)"} — TRAPPED`);
});
await step("F.3", "ESCAPE DOWN (Forge sheet): rack at its bottom — the tier card below must come into reach", async () => {
  // Park the rack in view first (in the box era the box-parking did this
  // implicitly; in the one-scroll era the panel can sit below the fold
  // after F.2's escape-up, and drags must start ON the rack).
  await bringPanelToView("forge-racks");
  const r = await escapeDown("forge-racks", "tier-card-forge");
  const belowIn = r.below && r.below.top < H - 40 && r.below.bottom > 0;
  if (r.moved >= 150 || belowIn) return pass(`host answered: ${Math.round(r.y0)} → ${Math.round(r.y1)} (${Math.round(r.moved)}px); tier card ${belowIn ? "in view" : "not yet in view"}${r.rack ? "" : " — no nested box; shelf and card share the sheet's one scroll"}`);
  return fail(`host did NOT move at the rack's bottom: ${Math.round(r.y0)} → ${Math.round(r.y1)}; tier card ${r.below ? "top=" + Math.round(r.below.top) : "not rendered"} — the card below the rack is walled off${r.rack ? ` (overscroll-behavior-y=${r.rack.overscrollY})` : ""} — TRAPPED`);
});
await step("F.4", "tap reach inside the Forge rack (hit-test a melt button)", async () => {
  await bringPanelToView("forge-racks");
  const p = await rackProbe("forge-racks", "tier-card-forge");
  if (!p.meltHit) return fail("no melt button within the viewport to hit-test");
  return /owns its centre/.test(p.meltHit) ? pass(p.meltHit) : fail(p.meltHit);
});
await step("F.6", "PASS MARK (Forge sheet): from the rack, reach the tier card below by touch and prove it owns its centre", async () => {
  for (let i = 0; i < 22; i++) {
    const p = await rackProbe("forge-racks", "tier-card-forge");
    if (!p.panel) return fail("no forge-racks panel — wrong surface for the pass mark");
    if (p.below && p.below.top > 40 && p.below.top < H - 260) break;
    const pt = p.rack ? rackPoint(p) : (await aimPoint("forge-racks")) || rackPoint(p);
    await dragUpFrom(pt.x, pt.y, 260);
  }
  const hit = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="tier-card-forge"]');
    if (!b) return "tier card not rendered";
    const r = b.getBoundingClientRect();
    if (!(r.top > 0 && r.top < ${H})) return "tier card out of view (top=" + Math.round(r.top) + ")";
    const el = document.elementFromPoint(r.x + r.width / 2, r.y + 40);
    return el ? (el.closest('[data-testid="tier-card-forge"]') ? "tier card owns its centre" : "COVERED by " + el.tagName + ' "' + (el.textContent || "").trim().slice(0, 30) + '"') : "none";
  })()`);
  return /owns its centre/.test(hit) ? pass(hit) : fail(hit);
});
await step("F.5", "close the Forge sheet", async () => {
  const pt = await evaluate(page, `(() => { const sp = document.querySelector('.sheet-panel'); if (!sp) return null; const b = [...sp.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Close'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (pt) { await tap(page, pt.x, pt.y); await sleep(1500); }
  if (await hasTestId("forge-racks")) return fail("Forge sheet did not close");
  return pass("sheet closed");
});

// ---------- Journey R — the Armory's ForgedRack, in the page flow ----------
await step("R.1", "enter the Armory — the forged rack's own metrics", async () => {
  await ensureStack();
  await dismissCard();
  let nav = null;
  for (let i = 0; i < 10 && !nav; i++) {
    nav = await findBtn("Armory", true).catch(() => null) || await findBtn(/Armory/).catch(() => null);
    if (!nav) { await dismissDebrief(); await dismissCard(); await sleep(2000); }
  }
  if (!nav) return fail("no Armory nav door after 20s of polling");
  await tap(page, nav.x, nav.y);
  await sleep(4000);
  await dismissAssignSheet();
  if (!(await hasTestId("armory-forged"))) return fail("Armory rendered no forged rack panel");
  const p = await rackProbe("armory-forged", "tier-card-armory");
  if (!p.rack) return pass(`rack panel stands ${p.panel.h}px tall and NO nested scroller overflows — the box never fills; window scrollY=${Math.round(p.winY)}`);
  return pass(`nested box: ${Math.round(p.rack.clientHeight)}px window over ${Math.round(p.rack.scrollHeight)}px of pieces (${p.rack.cards} cards × ~${p.rack.cardH}px), overflow-y=${p.rack.overflowY}, overscroll-behavior-y=${p.rack.overscrollY}`);
});
await step("R.2", "ESCAPE UP (Armory): rack at its top, drags on the rack — the page must answer", async () => {
  await bringPanelToView("armory-forged");
  const r = await escapeUp("armory-forged", "tier-card-armory");
  if (r.moved >= 150) return pass(`page answered: scrollY ${Math.round(r.y0)} → ${Math.round(r.y1)} (${Math.round(r.moved)}px) from drags on the rack at its top${r.rack ? "" : " — no nested box; the rack stands in the page's own flow"}`);
  return fail(`page did NOT move: scrollY ${Math.round(r.y0)} → ${Math.round(r.y1)} across 4 drags starting on the rack${r.rack ? ` (box at its top, overscroll-behavior-y=${r.rack.overscrollY})` : " (no nested box — the page itself refuses)"} — TRAPPED`);
});
await step("R.3", "ESCAPE DOWN (Armory): rack at its bottom — the tier card below must come into reach", async () => {
  const r = await escapeDown("armory-forged", "tier-card-armory");
  const belowIn = r.below && r.below.top < H - 40 && r.below.bottom > 0;
  if (r.moved >= 150 || belowIn) return pass(`page answered: scrollY ${Math.round(r.y0)} → ${Math.round(r.y1)} (${Math.round(r.moved)}px); tier card ${belowIn ? "in view" : "not yet in view"}${r.rack ? "" : " — no nested box; shelf and card share the page's one scroll"}`);
  return fail(`page did NOT move at the rack's bottom: scrollY ${Math.round(r.y0)} → ${Math.round(r.y1)}; tier card ${r.below ? "top=" + Math.round(r.below.top) : "not rendered"} — walled off${r.rack ? ` (overscroll-behavior-y=${r.rack.overscrollY})` : ""} — TRAPPED`);
});
await step("R.4", "tap reach inside the Armory rack (hit-test a melt button)", async () => {
  await bringPanelToView("armory-forged");
  const p = await rackProbe("armory-forged", "tier-card-armory");
  if (!p.meltHit) return fail("no melt button within the viewport to hit-test");
  return /owns its centre/.test(p.meltHit) ? pass(p.meltHit) : fail(p.meltHit);
});
await step("R.5", "PASS MARK: from the rack, reach the tier card below by touch and prove it owns its centre", async () => {
  // From wherever the escapes left us: drag on the rack surface (finger up)
  // until the armory tier card stands in view, then hit-test its centre.
  for (let i = 0; i < 14; i++) {
    const p = await rackProbe("armory-forged", "tier-card-armory");
    if (!p.panel) return fail("no armory-forged panel — wrong surface for the pass mark");
    if (p.below && p.below.top > 40 && p.below.top < H - 260) break;
    const pt = p.rack ? rackPoint(p) : (await aimPoint("armory-forged")) || rackPoint(p);
    await dragUpFrom(pt.x, pt.y, 260);
  }
  const hit = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="tier-card-armory"]');
    if (!b) return "tier card not rendered";
    const r = b.getBoundingClientRect();
    if (!(r.top > 0 && r.top < ${H})) return "tier card out of view (top=" + Math.round(r.top) + ")";
    const px = r.x + r.width / 2, py = r.y + 40;
    const el = document.elementFromPoint(px, py);
    if (!el) return "none at " + Math.round(px) + "," + Math.round(py);
    if (el.closest('[data-testid="tier-card-armory"]')) return "tier card owns its centre";
    const er = el.getBoundingClientRect();
    const diag = "card=" + Math.round(r.x) + "," + Math.round(r.top) + " " + Math.round(r.width) + "x" + Math.round(r.height)
      + "; point=" + Math.round(px) + "," + Math.round(py)
      + "; cover=" + el.tagName + "." + String(el.className).slice(0, 40) + " at " + Math.round(er.x) + "," + Math.round(er.y) + " " + Math.round(er.width) + "x" + Math.round(er.height)
      + "; scrollY=" + Math.round(window.scrollY) + " docH=" + document.documentElement.scrollHeight;
    return "COVERED by " + el.tagName + ' "' + (el.textContent || "").trim().slice(0, 30) + '" — ' + diag;
  })()`);
  return /owns its centre/.test(hit) ? pass(hit) : fail(hit);
});

console.log(`\n[fg] JS exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL");
console.log(`[fg] ${results.filter((r) => r.status === "PASS").length} PASS · ${fails.length} FAIL`);
process.exit(fails.length ? 1 : 0);
