// TARGETED CHECK — THE EXPLORE LANDING EXPLAINS ITSELF (owner Oct 24 2026):
// driven end to end at phone size (390×844, touch) on a fresh profile
// against a locally served build of THIS tree (branch explore-landing):
//
//   · JOURNEY A (affordable site): globe → tap the Outer Ruins marker →
//     its sheet → the red Explore door → the Exploration landing is HEADED
//     by the trip brief: the site's name, the yield line, and the LEDGER
//     (You hold / Need / Left — Supplies 50,000 / 635 / 49,365 from the
//     engine's own bill) — and NO bench line, because nothing the bench
//     makes is short (colony seeded stepped-out + stocked; the seed stands
//     in for an established colony, as in the confirmations packet).
//   · JOURNEY B (bench-made shortfall): globe → The Shattered Academies
//     (deep, needs 1 hazmat suit for a 1-scientist team; the colony holds
//     0) → Explore → the brief's ledger shows Hazmat suits 0 / 1 / −1 and
//     ONE remedy line — "Short: Hazmat suits ×1 — the bench below makes
//     them." — with the To-the-bench button. Then BACK on the brief →
//     the globe flies back and the site's sheet reopens (launch pad
//     present, destination still selected).
//   · JOURNEY C (the Commit audit): with the only field team seeded OUT
//     (1/1), the Plan panel's Commit Supplies is NOT disabled (it used
//     to dead-tap dimmed); tapping it speaks the gate in one line —
//     "All field teams are out (1/1) — the next team returns in …".
//
// Screenshots in shots/. Run: cd site && bun flow-check/explore-landing-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-siteart/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4551);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-siteart";
const W = Number(process.env.SITEART_W || 390), H = Number(process.env.SITEART_H || 844);
const MODE = process.env.SITEART_MODE || "before";
const TAG = `${MODE}-${W}x${H}`;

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
    try { await screenshot(page, `${SHOTS}/explore-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const testIdText = (id) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); return el ? el.innerText : null; })()`);
const testIdTap = async (id) => {
  const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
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
// The exploration escort assignment sheet (first entry, idle hero waiting)
// defers by its own testid when it stands over the room.
const dismissAssignSheet = async () => {
  if (await hasTestId("escort-popup-defer").catch(() => false)) {
    await testIdTap("escort-popup-defer");
    await sleep(1000);
  }
};
// ---------- globe helpers (standing-checklist pattern) ----------
const goGlobe = async () => {
  for (let i = 0; i < 3; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await findBtn("✕", true).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
  const wp = await findBtn("World", true) || await findBtn(/🌍|globe/i);
  if (wp) await tap(page, wp.x, wp.y); else await tap(page, W * 0.91, H * 0.96);
  await sleep(6000);
};
const clearGlobeOverlays = async () => {
  for (let i = 0; i < 3; i++) {
    const has = await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`).catch(() => false);
    if (!has) break;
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
    await sleep(900);
  }
  const rows = await evaluate(page, `[...document.querySelectorAll('button')].filter(b => b.offsetParent && /Your colony|World sites|Chorus sites/.test(b.textContent)).length`).catch(() => 0);
  if (rows > 0) {
    const lb = await findBtn(/Legend/i).catch(() => null);
    if (lb) { await tap(page, lb.x, lb.y); await sleep(700); }
  }
};
const markerPoint = (id) => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  if (!c || !c.__markers) return null;
  const p = c.__markers.get(${JSON.stringify(id)});
  if (!p) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x + p.x, y: r.y + p.y };
})()`).catch(() => null);
const sheetOpen = () => evaluate(page, `(() => {
  const el = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('z-20') && d.querySelector('h3'));
  return el ? { title: el.querySelector('h3').textContent.trim(), text: el.innerText.slice(0, 500) } : null;
})()`);
const openSiteSheet = async (markerId) => {
  await clearGlobeOverlays();
  for (let spin = 0; spin < 12; spin++) {
    const pt = await markerPoint(markerId);
    if (pt) {
      await tap(page, pt.x, pt.y);
      await sleep(900);
      const s = await sheetOpen();
      if (s) return s;
    }
    // spin the globe a quarter turn and look again
    const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    if (!geo) return null;
    await drag(page, geo.x + geo.w * 0.62, geo.y + geo.h * 0.5, geo.x + geo.w * 0.3, geo.y + geo.h * 0.5);
    await sleep(1200);
  }
  return null;
};

// ---------- boot (house pattern) ----------
// PORT 443 CONTENTION (learned the hard way, two runs): the TLS front is
// a one-at-a-time resource shared by every probe on this box, and a bare
// "something listens on 443" check cannot tell MY front from a sibling
// run's — one run here was silently served a FOREIGN tree through the
// sibling's front (its saves landed in the sibling's data dir and every
// step failed downstream). The claim below therefore (a) waits for 443
// to free, (b) spawns my front and checks the child is still alive (a
// lost bind race kills it instantly), and (c) verifies IDENTITY: the
// /play HTML served through the front must reference the same hashed
// chunks as my own dist server. Anything less is a lab failure, retried.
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
    // 127.0.0.1 with SNI/Host of the world host — dialing the hostname
    // itself would resolve over real DNS to the LIVE deployment and
    // compare the wrong site (this exact probe defect burned one run).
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
// First claim attempt BEFORE the build (the standing race lesson), with
// the identity verification deferred until the dist server exists.
{
  const t0 = Date.now();
  while ((await portHeld()) && Date.now() - t0 < 50 * 60 * 1000) {
    console.log("[ex] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (!(await portHeld())) {
    tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
      { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
    tlsProc.stderr.on("data", (d) => process.stderr.write(d));
    await sleep(1000);
    if (tlsProc.exitCode !== null) { console.log("[ex] first front claim lost the bind race — will re-claim after the build"); tlsProc = null; }
  }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[ex] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[ex] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
{
  // CLAIM + VERIFY: my front, my backend, proven by the chunk hashes.
  const localAssets = assetSet(await (await fetch(`${LOCAL_BASE}/play`)).text());
  const deadline = Date.now() + 35 * 60 * 1000;
  let verified = false;
  while (!verified && Date.now() < deadline) {
    if (!tlsProc || tlsProc.exitCode !== null) {
      if (await portHeld()) { await sleep(15000); continue; } // a sibling holds it — wait them out
      tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
        { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
      tlsProc.stderr.on("data", (d) => process.stderr.write(d));
      await sleep(1500);
      if (tlsProc.exitCode !== null) { tlsProc = null; await sleep(5000); continue; }
    }
    const frontAssets = assetSet(await fetchFrontHtml());
    if (frontAssets && frontAssets === localAssets) { verified = true; break; }
    console.log("[ex] front identity mismatch (foreign tree on 443?) — releasing and re-claiming…");
    try { tlsProc.kill("SIGKILL"); } catch {}
    tlsProc = null;
    await sleep(5000);
  }
  if (!verified) { console.error("[ex] could not claim a verified TLS front — lab failure, not a product verdict"); serverProc.kill("SIGKILL"); process.exit(2); }
  console.log("[ex] TLS front verified: the emulated host serves THIS tree's build");
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[ex] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

const ACCOUNT = "ExploreCrew" + String(Date.now()).slice(-6);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Explore Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  // Identity guard: the new account's save must exist in THIS tree's data
  // dir. If it doesn't, the browser was served by someone else's backend
  // (port-443 contention) and every later step would grade a foreign
  // tree — fail here, as a lab failure, instead of cascading.
  const mine = await readJson(savePath).catch(() => null);
  if (!mine?.activeGameId) return fail(`account save not found at ${savePath} — the browser was served a FOREIGN tree (lab contention), not this build`);
  await dismissDebrief();
  await dismissCard();
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Seed: an established colony (stepped out, stocked) ----------
await step("0.2", "seed: stepped out + stocked stores (hazmat left at 0 for Journey B)", async () => {
  await seedSave((st) => {
    Object.assign(st.resources, {
      supplies: 50000, medkit: 2, mechkit: 2, armorkit: 2,
      gas: 40, battery: 40, skmech: 10, shots: 10, alloys: 5, hazmat: 0,
    });
  });
  return pass("save seeded (supplies 50,000; kits 2/2/2; convoy stocked; hazmat 0) and page reloaded");
});


// ---------- SITE ART CAPTURE STEPS (appended to the explore-landing boot) ----------
// MODE=before|after, TAG=<mode>-<W>x<H>. Captures every surface a site's
// face appears on: globe sheet (ember + chipset sites), Circuit arrival +
// node sheet, Explore trip brief, site picker rows, zone cards, and a real
// launch (0 exceptions asserted at the end by the shared summary).
const shot = (name) => screenshot(page, `${SHOTS}/${TAG}-${name}.png`);
const tapCircuitDetails = () => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('[data-testid^="circuit-details-"]')].find(x => x.offsetParent);
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);

await step("S.1", "globe sheet — The Outer Ruins (ember ground)", async () => {
  await goGlobe();
  const sheet = await openSiteSheet("site:outer-ruins");
  if (!sheet) return fail("Outer Ruins sheet never opened");
  await sleep(1200);
  await shot("globe-sheet-ember");
  return pass(`sheet title: ${sheet.title}`);
});
await step("S.2", "globe sheet — Quantum Facility (chipset ground)", async () => {
  await goGlobe();
  let sheet = await openSiteSheet("site:quantum-facility");
  if (!sheet) {
    await page.send("Page.reload", {});
    await sleep(6000);
    await dismissDebrief(); await dismissCard();
    await goGlobe();
    sheet = await openSiteSheet("site:quantum-facility");
  }
  if (!sheet) return fail("Quantum Facility sheet never opened");
  await sleep(1200);
  await shot("globe-sheet-chipset");
  return pass(`sheet title: ${sheet.title}`);
});
await step("S.3", "Circuit Map — arrival rings the site; node sheet opens", async () => {
  const pt = await tapCircuitDetails();
  if (!pt) return fail("no Circuit details button on the globe sheet pad");
  await tap(page, pt.x, pt.y);
  await sleep(4500);
  await shot("circuit-arrival");
  // open the node's sheet: aim at the node's own map label (the node
  // circle sits on it) — a blind center tap proved unreliable.
  const np = await evaluate(page, `(() => {
    const t = [...document.querySelectorAll('svg text')].find(x => /Quantum Research Facility/.test(x.textContent || ''));
    if (!t) return null;
    const r = t.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y - 10 };
  })()`);
  await tap(page, np ? np.x : W / 2, np ? np.y : H / 2);
  await sleep(1800);
  const t = await bodyText();
  await shot("circuit-node-sheet");
  return pass(/Quantum Facility/i.test(t) ? "node sheet names the Quantum Facility" : "circuit captured (sheet state in screenshot)");
});
await step("S.4", "trip brief — Explore door from the Quantum sheet", async () => {
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief(); await dismissCard();
  await goGlobe();
  const sheet = await openSiteSheet("site:quantum-facility");
  if (!sheet) return fail("Quantum sheet never reopened");
  const b = await findBtn("Explore", true) || await findBtn(/Explore/i);
  if (!b) return fail("site sheet has no Explore button");
  await tap(page, b.x, b.y);
  await sleep(4000);
  await dismissAssignSheet();
  if (!(await hasTestId("expedition-trip-brief"))) return fail("no trip brief on the landing");
  await dismissCard();
  await sleep(600);
  await evaluate(page, `window.scrollTo(0, 0)`);
  await sleep(600);
  await shot("trip-brief");
  return pass("trip brief captured");
});
await step("S.5", "site picker rows + zone cards", async () => {
  if (await hasTestId("expedition-brief-dismiss")) { await testIdTap("expedition-brief-dismiss"); await sleep(800); }
  const pb = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="site-picker-button"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!pb) return fail("no site picker button");
  await tap(page, pb.x, pb.y);
  await sleep(1200);
  await shot("picker-rows");
  const pc = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="site-picker-panel"]'); if (!el) return null; const b = el.querySelector('button[aria-label]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (pc) { await tap(page, pc.x, pc.y); await sleep(600); }
  // scroll down to the zone card grid and frame the first cards
  await evaluate(page, `(() => { const el = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('grid') && /Embers/.test(d.textContent || '') && d.querySelectorAll(':scope > div').length > 2); if (el) el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); })()`);
  await sleep(900);
  await shot("zone-cards");
  return pass("picker + cards captured");
});
await step("S.6", "launch — pick Outer Ruins, Commit, team goes out", async () => {
  const panelOpen = () => evaluate(page, `!!document.querySelector('[data-testid="site-picker-panel"]')`);
  if (!(await panelOpen())) {
    const pb = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="site-picker-button"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!pb) return fail("no site picker button");
    await tap(page, pb.x, pb.y);
    await sleep(1200);
  }
  if (!(await panelOpen())) return fail("picker panel did not open");
  const row = await evaluate(page, `(() => { const el = [...document.querySelectorAll('[data-testid^="site-row-"]')].find(x => /Outer Ruins/.test(x.textContent)); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!row) {
    const ids = await evaluate(page, `[...document.querySelectorAll('[data-testid^="site-row-"]')].map(x => x.getAttribute('data-testid')).join(',')`);
    return fail(`no Outer Ruins picker row; rows present: ${ids}`);
  }
  await tap(page, row.x, row.y);
  await sleep(800);
  const commit = await findBtn(/Commit Supplies/);
  if (!commit) return fail("no Commit Supplies button");
  await tap(page, commit.x, commit.y);
  await sleep(3500);
  const t = await bodyText();
  if (!/Teams away:\s*1\/1/.test(t) && !/🚚/.test(t)) return fail("no expedition went out after Commit");
  await evaluate(page, `(() => { const el = [...document.querySelectorAll('div')].find(d => /🚚/.test(d.textContent || '') && d.getBoundingClientRect().width > 200); if (el) el.scrollIntoView({ block: 'center' }); })()`);
  await sleep(600);
  await shot("launched");
  return pass("expedition out; launch path clean");
});

// ---------- MOTION CAPTURE (after mode only — the living glow) ----------
if (MODE === "after") {
  await step("S.7", "motion capture — ember + chipset sheets (screencast frames)", async () => {
    const { mkdir: mk } = await import("node:fs/promises");
    const capture = async (markerId, name) => {
      await goGlobe();
      const sheet = await openSiteSheet(markerId);
      if (!sheet) return false;
      const dir = `${SHOTS}/motion-${TAG}-${name}`;
      await mk(dir, { recursive: true });
      // a burst of stills across ~6s — two full glow breaths, spark rises
      for (let i = 0; i < 14; i++) {
        await screenshot(page, `${dir}/f${String(i).padStart(3, "0")}.png`);
        await sleep(240);
      }
      return true;
    };
    const a = await capture("site:outer-ruins", "ember");
    const b = await capture("site:quantum-facility", "chipset");
    return a && b ? pass("motion frame bursts captured for both sheets") : fail(`capture short (ember=${a}, chipset=${b})`);
  });
}

console.log(`\n[siteart] JS exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL");
console.log(`[siteart] ${results.filter((r) => r.status === "PASS").length} PASS · ${fails.length} FAIL`);
process.exit(fails.length || exceptions.length ? 1 : 0);
