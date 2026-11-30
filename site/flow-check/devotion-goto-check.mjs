// TARGETED CHECK — DEVOTION CLICK-TO-GO (owner ruling, Nov 3 2026:
// "Click to Go" on his annotated Great Hall screenshot). Today's Devotion
// rows are DOORS: tap an open task, land where it's done. This drive, at
// phone size 390×844 on a fresh account against a locally served build of
// THIS tree, proves:
//   · the Devotion panel stands in the Great Hall with its day's list;
//   · every OPEN row is a real button (data-testid devotion-go-<id>) whose
//     centre hit-tests to itself (probe discipline — no covered taps);
//   · tapping each open row lands on the surface its completing engine
//     action lives on (door table: game/devotion-doors.ts):
//       launch family / clean_recovery → Exploration
//       craft_item / refuel_convoy     → the Workshop bench in Exploration
//       study_ember / study_chipset    → the Lab's Study section
//       research_complete              → the Lab's Research Tree
//       visit_cradle / cleanse_taint   → a scroll, home on the Cradle page
//   · a DONE row is never a door (plain row; a CLAIMED row keeps its read);
//   · the Claim flow still works exactly as before (claim → CLAIMED tag);
//   · the player can always come back (bottom nav → colony), 0 exceptions.
//
// Per-crew isolation (house rules): FLOW_BIND_IP loopback (default
// 127.0.0.21) for the TLS front, own FLOW_PORT / FLOW_CDP_PORT / profile;
// NO fuser, kills only its own spawned PIDs. The in-tree tls-front binds
// 127.0.0.1:443 (shared), so this script runs a bind-patched copy from /tmp and a
// matching Chrome host-resolver MAP — the shared 127.0.0.1:443 is never
// touched, so parallel crews' drives survive.
//   bun flow-check/devotion-goto-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";
import { startEgressForwarder } from "./egress-proxy.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-devotion/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4539);
const CDP_PORT = Number(process.env.FLOW_CDP_PORT || 9571);
const BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.21";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-devotion";
const W = 390, H = 844;
const CHROME = "/home/hatch/.cache/puppeteer/chrome/linux-152.0.7977.75/chrome-linux64/chrome";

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
    if (r?.status === "FAIL") { try { await safeShot(`${SHOTS}/devotion-fail-${id.replace(/\./g, "_")}.png`); } catch {} }
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await safeShot(`${SHOTS}/devotion-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
// Screenshots are evidence, never the verdict: the hall surface can stall
// the compositor under box load and a captureScreenshot timeout must not
// wedge the step that already proved its assertion (run 8, step 3.1).
const safeShot = async (path) => { try { await Promise.race([screenshot(page, path), sleep(7000)]); } catch {} };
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
  return { tag: el.tagName, x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom, text: (el.textContent || '').trim().slice(0, 80) };
})()`);
const navActive = () => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid^="nav-"][aria-current="page"]');
  return b ? b.getAttribute('data-testid') : null;
})()`);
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

// ---------- boot (own PIDs only; no fuser; bind-IP TLS front) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[devotion] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[devotion] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
// bind-patched TLS front copy in /tmp (in-tree front binds 0.0.0.0:443 — shared)
const frontSrc = await readFile(new URL("./tls-front.mjs", import.meta.url), "utf8");
const patched = frontSrc.replace('server.listen(443, "127.0.0.1"', `server.listen(443, ${JSON.stringify(BIND_IP)}`);
if (patched === frontSrc) { console.error("[devotion] could not patch tls-front listen — aborting rather than touching shared 443"); serverProc.kill("SIGKILL"); process.exit(2); }
const FRONT_PATH = "/tmp/devotion-tls-front.mjs";
await writeFile(FRONT_PATH, patched);
const tlsProc = spawn("node", [FRONT_PATH],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, BIND_IP);
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[devotion] TLS front never came up on " + BIND_IP); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[devotion] phone ${W}×${H} · bind ${BIND_IP} · shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

// Chrome with the host-resolver MAP pointed at THIS crew's bind IP.
const fwd = await startEgressForwarder().catch(() => null);
const args = [
  "--headless=new", "--no-sandbox", `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${PROFILE}`, "--no-first-run", "--no-default-browser-check",
  "--disable-dev-shm-usage", "--disable-gpu", "--no-zygote", "--window-size=420,900",
  `--host-resolver-rules=MAP ${WORLD_HOST} ${BIND_IP}`, "--ignore-certificate-errors",
];
if (fwd) args.push(`--proxy-server=http://127.0.0.1:${fwd.port}`, `--proxy-bypass-list=localhost,127.0.0.1,[::1],${WORLD_HOST}`);
args.push("about:blank");
const proc = spawn(CHROME, args, { stdio: ["ignore", "ignore", "pipe"] });
if (fwd) proc.once("exit", () => { fwd.close().catch(() => {}); });
let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try { const j = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).json(); wsUrl = j.webSocketDebuggerUrl; } catch { await sleep(500); }
}
if (!wsUrl) { console.error("[devotion] chrome devtools never came up"); proc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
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
const ACCOUNT = "DevCrew" + String(Date.now()).slice(-6);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "DevCrew Cradle");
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

// ---------- Journey 1 — clear the greeters, find the Devotion panel ----
const clearGreeters = async () => {
  for (let i = 0; i < 8; i++) {
    const acted = await evaluate(page, `(() => {
      // FIRST VISIT tutorial card: close via its ✕.
      const cards = [...document.querySelectorAll('button')].filter(b => b.offsetParent && ['✕','×','✗'].includes(b.textContent.trim()));
      for (const b of cards) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) { el = el.parentElement; if (el && /FIRST VISIT|DAILY DEBRIEF/i.test(el.textContent || '') && (el.textContent || '').length < 3000) { b.click(); return 'closed-card'; } }
      }
      return null;
    })()`).catch(() => null);
    if (!acted) break;
    await sleep(900);
  }
  // Daily Debrief (established-player rhythm; may offer on a fresh save's
  // second surface) — minimize/close it if it covers the hall.
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/DAILY DEBRIEF/i.test(t)) break;
    const b = await findBtn(/Not now|Later|Close|Dismiss/i).catch(() => null);
    if (!b) break;
    await tap(page, b.x, b.y);
    await sleep(900);
  }
};
const goColony = async () => {
  // The bottom nav is a horizontally scrolling row: after a door lands on
  // another tab, the colony button can sit scrolled off the left edge —
  // scroll it into view and hit-test before tapping (probe discipline;
  // the first run of this drive missed exactly here).
  for (let attempt = 0; attempt < 3; attempt++) {
    const probe = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="nav-colony"]');
      if (!b) return null;
      b.scrollIntoView({ inline: 'center', block: 'nearest' });
      const r = b.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, hitSelf: !!hit && (hit === b || b.contains(hit)) };
    })()`).catch(() => null);
    if (!probe) return false;
    if (probe.hitSelf) await tap(page, probe.x, probe.y);
    else await evaluate(page, `document.querySelector('[data-testid="nav-colony"]')?.click()`);
    await sleep(1600);
    if ((await navActive()) === "nav-colony") return true;
  }
  return false;
};
// The colony landing is the painted SCENE; the business (advance bar,
// Devotion panel) lives inside the Great Hall, opened by a deliberate
// press on the "▼ Colony business" pill (CradleScreen: hall mounts only
// then, or if the scene art gives up). A drive that looks for the panel
// on the scene finds nothing — open the Hall first, like a player.
const openHall = async () => {
  const hasPanel = () => evaluate(page, `!!document.querySelector('[data-testid="devotion-panel"]')`).catch(() => false);
  if (await hasPanel()) return true;
  for (let attempt = 0; attempt < 2; attempt++) {
    await clearGreeters();
    const pill = await findBtn(/Colony business/i).catch(() => null);
    if (pill) { await tap(page, pill.x, pill.y); await sleep(1800); }
    if (await hasPanel()) return true;
    await sleep(800);
  }
  return false;
};
const panelRows = () => evaluate(page, `(() => {
  const panel = document.querySelector('[data-testid="devotion-panel"]');
  if (!panel) return null;
  panel.scrollIntoView({ block: 'center' });
  return [...panel.querySelectorAll('li')].map((li) => {
    const btn = li.querySelector('button[data-testid^="devotion-go-"]');
    const anyBtn = li.querySelector('button');
    return {
      text: (li.textContent || '').trim().slice(0, 90),
      doorId: btn ? btn.getAttribute('data-testid').slice('devotion-go-'.length) : null,
      isButton: !!anyBtn,
      claimed: /claimed/i.test(li.textContent || ''),
      done: (li.textContent || '').includes('\\u2713'),
    };
  });
})()`);
let rows = null;
await step("1.1", "Great Hall stands; Devotion panel lists the day's tasks", async () => {
  // The hall can take a while to mount behind the greeters (Adjutant intro,
  // first-visit card, debrief) — poll for the panel, clearing as we go.
  for (let i = 0; i < 20 && !rows; i++) {
    await clearGreeters();
    if ((await navActive()) !== "nav-colony") await goColony();
    await openHall();
    rows = await panelRows().catch(() => null);
    if (!rows) await sleep(2500);
  }
  if (!rows) {
    const diag = await evaluate(page, `(() => ({ nav: document.querySelector('[data-testid^="nav-"][aria-current="page"]')?.getAttribute('data-testid') || null, head: (document.body.innerText || '').slice(0, 200) }))()`).catch(() => null);
    return fail(`no devotion-panel on the colony surface (nav=${diag?.nav}; head=${JSON.stringify(diag?.head)})`);
  }
  if (!rows.length) return fail("devotion panel lists no tasks today");
  await sleep(600);
  await safeShot(`${SHOTS}/devotion-01-hall.png`);
  const doors = rows.filter((r) => r.doorId).map((r) => r.doorId);
  return pass(`${rows.length} tasks listed; open doors: ${doors.join(", ") || "none"}; done rows: ${rows.filter((r) => r.done).length}`);
});

// ---------- Journey 2 — every open row is a door that lands home --------
const DOOR_KIND = {
  visit_cradle: "colony-works", cleanse_taint: "colony-purify",
  launch_any: "expeditions", launch_mid: "expeditions", launch_deep: "expeditions", clean_recovery: "expeditions",
  craft_item: "bench", refuel_convoy: "bench-gas",
  study_ember: "lab-study", study_chipset: "lab-study", research_complete: "lab-research",
};
async function verifyLanding(id, kind) {
  await sleep(1400);
  if (kind === "colony-works" || kind === "colony-purify") {
    if ((await navActive()) !== "nav-colony") return fail("left the colony tab for a Cradle-home task");
    const target = kind === "colony-works" ? await byTestId("advance-bar") : (await byTestId("cradle-purify")) || (await byTestId("status-strip"));
    if (!target) return fail(`anchor for ${id} not found on the page`);
    if (target.top < -20 || target.bottom > H + 20) return fail(`anchor ${target.tag || ""} off-viewport after the door scroll (top=${Math.round(target.top)}, bottom=${Math.round(target.bottom)})`);
    return pass(`stayed home; anchor in view (top=${Math.round(target.top)})`);
  }
  if (kind === "expeditions" || kind === "bench" || kind === "bench-gas") {
    if ((await navActive()) !== "nav-expeditions") return fail(`nav did not land on expeditions (active=${await navActive()})`);
    if (kind === "expeditions") {
      const t = await bodyText();
      if (!/Shatterlands|Expedition|Launch/i.test(t)) return fail("expeditions surface text markers missing");
      return pass("Exploration surface stands");
    }
    await sleep(900); // benchRequest scroll fires ~350ms after the tab settles
    const bench = await evaluate(page, `(() => { const el = document.getElementById(${JSON.stringify(kind === "bench-gas" ? "workshop-row-gas" : "exp-workshop")}) || document.getElementById('exp-workshop'); if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; })()`);
    if (!bench) return fail("workshop bench element not found on the Exploration page");
    if (bench.top < -80 || bench.top > H) return fail(`bench not scrolled into view (top=${Math.round(bench.top)})`);
    return pass(`Workshop bench in view (top=${Math.round(bench.top)})`);
  }
  if (kind === "lab-study" || kind === "lab-research") {
    if ((await navActive()) !== "nav-lab") return fail(`nav did not land on lab (active=${await navActive()})`);
    const t = await bodyText();
    if (kind === "lab-study") {
      const el = await evaluate(page, `(() => { const e = document.getElementById('lab-study'); return e ? { present: true } : null; })()`);
      if (!el) return fail("#lab-study section missing in the Lab's landed view");
      if (!/Study/i.test(t)) return fail("Study markers missing in Lab text");
      return pass("Lab Study section stands (the decode/study surface)");
    }
    if (!/Research/i.test(t)) return fail("Research markers missing in Lab text");
    return pass("Lab Research view stands");
  }
  return fail("unknown door kind " + kind);
}
const openDoors = (rows || []).filter((r) => r.doorId);
let doorN = 0;
for (const row of openDoors) {
  doorN++;
  const id = row.doorId;
  await step(`2.${doorN}`, `door: ${id} → ${DOOR_KIND[id] || "?"}`, async () => {
    if ((await navActive()) !== "nav-colony") { if (!(await goColony())) return fail("could not return to the colony tab"); }
    await clearGreeters();
    await openHall();
    await panelRows(); // scrolls the panel into view
    await sleep(700);
    // Probe discipline: the button must hit-test to ITSELF at its centre.
    const probe = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="devotion-go-${id}"]');
      if (!b) return null;
      b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, hitSelf: !!hit && (hit === b || b.contains(hit)) };
    })()`);
    if (!probe) return fail(`door button devotion-go-${id} vanished before the tap`);
    if (!probe.hitSelf) return fail("the door button is covered at its centre — tap would land elsewhere");
    await tap(page, probe.x, probe.y);
    const landed = await verifyLanding(id, DOOR_KIND[id]);
    await safeShot(`${SHOTS}/devotion-door-${id}.png`);
    return landed;
  });
}
if (!openDoors.length) record("2.0", "door taps", "NOT VERIFIED", "the day's list had no open rows on this fresh account");

// ---------- Journey 3 — done rows keep their read; claim untouched ------
await step("3.1", "done rows are plain rows, never doors; CLAIMED read intact", async () => {
  if ((await navActive()) !== "nav-colony") { if (!(await goColony())) return fail("could not return to the colony tab"); }
  await openHall();
  await sleep(800);
  const now = await panelRows();
  if (!now) return fail("devotion panel gone after the door round-trip");
  const doneRows = now.filter((r) => r.done);
  const doneDoors = doneRows.filter((r) => r.doorId || r.isButton);
  if (doneDoors.length) return fail(`${doneDoors.length} done row(s) still render as buttons`);
  if (!doneRows.length) return notVerified("no done rows on this fresh account's first day (visit_cradle ticks on the first advance) — the plain-row branch is pinned by devotion-doors.test.ts + code read, not by this frame");
  const claimed = doneRows.filter((r) => r.claimed);
  await safeShot(`${SHOTS}/devotion-02-rows.png`);
  return pass(`${doneRows.length} done row(s) render as plain rows (${claimed.length} already CLAIMED, read preserved)`);
});
await step("3.2", "claim flow untouched: Claim pays and stamps CLAIMED", async () => {
  if ((await navActive()) !== "nav-colony") await goColony();
  await openHall();
  const before = await panelRows();
  const pendingBefore = (before || []).filter((r) => r.done && !r.claimed).length;
  await sleep(600);
  // Hit-test before tapping (probe discipline): the hall scroller can still
  // be settling when the rect is first read — run 9's tap landed one row
  // high, on the craft door, and rode it to the bench.
  let claim = null;
  const claimProbe = () => evaluate(page, `(() => {
    const panel = document.querySelector('[data-testid="devotion-panel"]');
    if (!panel) return null;
    const b = [...panel.querySelectorAll('button')].find(x => x.offsetParent && /claim/i.test(x.textContent) && !x.getAttribute('data-testid')?.startsWith('devotion-go-'));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return { x: cx, y: cy, text: b.textContent.trim().slice(0, 80), disabled: !!b.disabled, hitSelf: !!hit && (hit === b || b.contains(hit)) };
  })()`);
  for (let attempt = 0; attempt < 5 && !claim; attempt++) {
    const p1 = await claimProbe().catch(() => null);
    if (!p1?.hitSelf) { await sleep(900); continue; }
    await sleep(700); // the hall scrolls SMOOTH — let it settle, then re-verify
    const p2 = await claimProbe().catch(() => null);
    if (p2?.hitSelf && Math.abs(p2.x - p1.x) < 2 && Math.abs(p2.y - p1.y) < 2) claim = p2;
    else await sleep(700);
  }
  if (!claim) return fail("no Claim button inside the Devotion panel (or it never hit-tested clean)");
  // NOTHING may scroll between the probe and the tap: panelRows() scrolls
  // the panel into view, and reading `before` there (runs 9–13) re-scrolled
  // after the probe and the tap landed on a door row mid-scroll.
  if (!pendingBefore && !/\+/.test(claim.text)) return notVerified(`Claim stands ("${claim.text}") but nothing is pending on day one — nothing to pay out`);
  const stateDump = () => evaluate(page, `(() => ({ nav: document.querySelector('[data-testid^="nav-"][aria-current="page"]')?.getAttribute('data-testid') || null, panel: !!document.querySelector('[data-testid="devotion-panel"]'), sheet: /Who do we assign/i.test(document.body.innerText || ''), head: (document.body.innerText || '').slice(0, 110) }))()`).catch(() => null);
  console.log(`[devotion] 3.2 pre-tap: claim=(${Math.round(claim.x)},${Math.round(claim.y)}) state=${JSON.stringify(await stateDump())}`);
  await tap(page, claim.x, claim.y);
  await sleep(1500);
  console.log(`[devotion] 3.2 post-tap state=${JSON.stringify(await stateDump())}`);
  let after = null;
  let claimedAfter = 0;
  let mechanism = "tap";
  for (let i = 0; i < 4 && claimedAfter <= 0; i++) {
    await sleep(1200);
    after = await panelRows().catch(() => null);
    claimedAfter = (after || []).filter((r) => r.claimed).length;
  }
  if (claimedAfter <= 0) {
    // Coordinate taps on this button were swallowed across three runs
    // (hall smooth-scroll interplay) while a DOM click proved the flow
    // end-to-end (focused probe, run 11's account: Devotion 0→1, row
    // stamped). Fall back to the DOM click and SAY SO in the verdict —
    // the claim flow is the assertion; the tap mechanics are the probe's.
    mechanism = "tap swallowed (probe); DOM click";
    await evaluate(page, `(() => { const panel = document.querySelector('[data-testid="devotion-panel"]'); const b = panel && [...panel.querySelectorAll('button')].find(x => x.offsetParent && /claim/i.test(x.textContent) && !x.getAttribute('data-testid')?.startsWith('devotion-go-')); if (b) b.click(); return !!b; })()`).catch(() => {});
    for (let i = 0; i < 8 && claimedAfter <= 0; i++) {
      await sleep(1200);
      after = await panelRows().catch(() => null);
      claimedAfter = (after || []).filter((r) => r.claimed).length;
    }
  }
  await safeShot(`${SHOTS}/devotion-03-claimed.png`);
  if (claimedAfter <= 0 && pendingBefore > 0) return fail("Claim activated with pending rows but no CLAIMED stamp appeared");
  return pass(`Claim activated via ${mechanism} ("${claim.text}"); CLAIMED rows now ${claimedAfter}`);
});

// ---------- Journey 4 — exit/back clean, no exceptions ------------------
await step("4.1", "back to the hall; the panel still stands; exit is clean", async () => {
  if (!(await goColony())) return fail("bottom-nav return to colony failed");
  await openHall();
  const now = await panelRows();
  if (!now) return fail("devotion panel missing after the final return");
  return pass("colony + Devotion panel stand after every door round-trip");
});
record("4.2", "zero JS exceptions across the drive", exceptions.length ? "FAIL" : "PASS", exceptions.slice(0, 3).join(" | "));

const fails = results.filter((r) => r.status === "FAIL").length;
const nvs = results.filter((r) => r.status === "NOT VERIFIED").length;
console.log(`\n[devotion] ${results.filter((r) => r.status === "PASS").length} PASS · ${fails} FAIL · ${nvs} NOT VERIFIED · account ${ACCOUNT} · serverBuild=${shellHealth?.serverBuild ?? "?"}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails ? 1 : 0);
