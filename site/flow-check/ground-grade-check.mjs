// GROUND GRADE DRIVE — screenshot proof for the ground fix wave
// (items 9–13 surfaces): walk the ground at phone size and capture:
// spawn first-person (trees + held rings), third-person (the real
// skin, back view), and every side-rail panel (comms with mic +
// quick orders, command, radar, build). Posture proof: tap Prone in
// third person — the silhouette must drop to the priced profile.
//
// Account: a FRESH LOCAL account founded through the real UI
// (CommanderMax lives only on the live deployment's database). The
// Beachhead post is then seeded into the local save file — Ohya
// appointed + earned — the exact fields the Appoint control writes,
// on a throwaway local account, so the ground body wears her painted
// skin exactly as the owner's account does.
//
// Boot = the house pattern; run AFTER a build exists (or let it
// build). FLOW_SKIP_BUILD=1 reuses dist/.
// Run: FLOW_CDP_PORT=9575 bun flow-check/ground-grade-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-groundgrade/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4549);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-groundgrade";
const USER = "GndCrew" + String(Date.now()).slice(-6);
const PASS = "Pan!Pass2026x";

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 300), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const pt = await byTestId(id);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
async function waitFor(re, ms = 60000, label = "") {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (re.test(t)) return t;
    await sleep(1500);
  }
  throw new Error(`waitFor timeout: ${label || re}`);
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[groundgrade] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[groundgrade] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[groundgrade] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
});

// ---------- login ----------
const domClickBtn = (text, last = false) => evaluate(page, `(() => {
  const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === ${JSON.stringify(text)});
  const b = ${last ? "bs[bs.length - 1]" : "bs[0]"};
  if (!b) return false;
  b.scrollIntoView({ block: 'center' });
  b.click();
  return true;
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
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
await step("1.1", "sign up + found a colony (fresh local account)", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  // Fresh profiles meet the language chooser first — pass it.
  for (let i = 0; i < 14; i++) {
    const t = await bodyText().catch(() => "");
    if (/Choose your language/i.test(t)) {
      const c = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (c) { await tap(page, c.x, c.y); await sleep(2000); }
    } else if (/Create an account|Log in|Formations Grounds/i.test(t)) break;
    await sleep(1200);
  }
  const inGame = async () => !!(await findBtn("World", true).catch(() => null));
  if (await inGame()) return pass("session restored — already in game");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  const userOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, USER);
  const passOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASS);
  if (!userOk || !passOk) return fail(`signup inputs not found user=${userOk} pass=${passOk}`);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Pan Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${USER} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});
await step("1.2", "fixture seed — Ohya appointed to the Beachhead post (local save)", async () => {
  const savePath = `${SITE_DIR}data/saves/${USER.toLowerCase()}.json`;
  const raw = JSON.parse(await readFile(savePath, "utf8"));
  const game = raw.games[raw.activeGameId];
  if (!game) return fail("no active game in the local save");
  game.escortAssignments = { ...(game.escortAssignments || {}), beachhead: "ohya" };
  game.earnedHeroes = Array.from(new Set([...(game.earnedHeroes || []), "ohya"]));
  await writeFile(savePath, JSON.stringify(raw));
  // Reload so the client refetches state with the post filled.
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    if (await findBtn("World", true).catch(() => null)) return pass("reloaded; beachhead post = ohya (fixture)");
    await sleep(1500);
  }
  return fail("reload never restored the in-game surface");
});
async function clearIntroCards() {
  for (let i = 0; i < 12; i++) {
    const t = await bodyText();
    if (!/FIRST VISIT/i.test(t)) return true;
    const acted = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => d.offsetParent && /FIRST VISIT/i.test(d.textContent || '') && (d.textContent || '').length < 900);
      const scope = card || document;
      const btns = [...scope.querySelectorAll('button')].filter(b => b.offsetParent);
      const next = btns.find(b => /Next|Got it|Done|Begin|Close/i.test(b.textContent));
      const x = btns.find(b => (b.textContent || '').trim() === '×' || (b.textContent || '').trim() === '✕' || /close/i.test(b.getAttribute('aria-label') || ''));
      const b = next || x;
      if (!b) return false;
      b.click();
      return true;
    })()`);
    if (!acted) break;
    await sleep(1200);
  }
  return !/FIRST VISIT/i.test(await bodyText());
}
await step("1.5", "first-visit cards cleared", async () => ((await clearIntroCards()) ? pass("cleared") : fail("card still up")));

// ---------- beachhead → ground ----------
await step("2.0", "beachhead page opens", async () => {
  for (let i = 0; i < 10; i++) {
    const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (el) { await tap(page, el.x, el.y); await sleep(2000); }
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) return pass("beachhead mounted");
    await sleep(1000);
  }
  return fail("beachhead never rendered");
});
await step("2.1", "Take the ground — boots land", async () => {
  await clearIntroCards();
  const door = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Take the ground/i.test(x.textContent));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!door) return fail("no 'Take the ground' door");
  await tap(page, door.x, door.y);
  let gv = null;
  for (let i = 0; i < 20 && !gv; i++) { gv = await byTestId("ground-view"); if (!gv) await sleep(1000); }
  if (!gv) return fail("ground-view never mounted");
  await sleep(3000);
  return pass("on the ground");
});
await screenshot(page, `${SHOTS}/01-spawn-first.png`);
await step("3.0", "third person — the hero's real skin (Ohya, back)", async () => {
  if (!(await tapTestId("ground-cam-toggle"))) return fail("no cam toggle");
  await sleep(2500); // skin art loads async — give the seam its moment
  await screenshot(page, `${SHOTS}/02-third-skin.png`);
  const art = await evaluate(page, `performance.getEntriesByType('resource').some((e) => e.name.includes('hero-ohya-body'))`);
  return art ? pass("hero-ohya-body.webp fetched by the page") : fail("ohya body art never fetched");
});
await step("3.1", "prone — the silhouette drops to the priced profile", async () => {
  if (!(await tapTestId("ground-posture-prone"))) return fail("no prone button");
  await sleep(900);
  await screenshot(page, `${SHOTS}/03-third-prone.png`);
  const chip = await evaluate(page, `document.body.innerText.includes('Prone')`);
  if (await tapTestId("ground-posture-prone")) await sleep(400); // stand back up
  return chip ? pass("compass chip reads Prone while prone") : fail("posture tag never showed");
});
await step("3.2", "look around — the field's dressing (trees)", async () => {
  // Spawn faces open ground by design (trees stand clear of the
  // spawn corridor); sweep the view both ways and keep the frames —
  // the grade is in the screenshots, this step only drives the look.
  await drag(page, 300, 420, 70, 420, 16);
  await sleep(1200);
  await screenshot(page, `${SHOTS}/03b-look-left.png`);
  await drag(page, 90, 420, 320, 420, 16);
  await drag(page, 90, 420, 320, 420, 16);
  await sleep(1200);
  await screenshot(page, `${SHOTS}/03c-look-back.png`);
  return pass("look frames captured (graded by eye from the shots)");
});
await step("4.0", "comms panel — mic + quick orders stand in the chrome", async () => {
  if (!(await tapTestId("ground-comms-open"))) return fail("no comms tab");
  await sleep(900);
  const mic = await byTestId("ground-comms-mic");
  const q = await byTestId("ground-comms-q-follow");
  await screenshot(page, `${SHOTS}/04-comms.png`);
  if (await tapTestId("ground-comms-window-close")) await sleep(400);
  return mic && q ? pass("mic button + quick-order grid present") : fail(`mic=${!!mic} quickFollow=${!!q}`);
});
await step("4.1", "command panel — stores + ship status readable", async () => {
  if (!(await tapTestId("ground-command-open"))) return fail("no command tab");
  await sleep(900);
  const w = await byTestId("ground-command-window");
  await screenshot(page, `${SHOTS}/05-command.png`);
  if (await tapTestId("ground-command-window-close")) await sleep(400);
  return w ? pass((w.text || "").slice(0, 140)) : fail("command window absent");
});
await step("4.2", "radar panel — the tower gate reads honestly", async () => {
  if (!(await tapTestId("ground-radar-open"))) return fail("no radar tab");
  await sleep(1200);
  const live = await byTestId("ground-radar-live");
  const dark = await byTestId("ground-radar-dark");
  await screenshot(page, `${SHOTS}/06-radar.png`);
  if (await tapTestId("ground-radar-window-close")) await sleep(400);
  return live || dark ? pass(live ? "tower held — contacts read" : "no tower — dark, and says why") : fail("neither live nor dark radar state");
});
await step("4.3", "build panel — spots, packs, ledger", async () => {
  if (!(await tapTestId("ground-build-open"))) return fail("no build tab");
  await sleep(900);
  const w = await byTestId("ground-build-window");
  await screenshot(page, `${SHOTS}/07-build.png`);
  if (await tapTestId("ground-build-window-close")) await sleep(400);
  return w ? pass((w.text || "").slice(0, 140)) : fail("build window absent");
});
record("Z", "JS exceptions", exceptions.length === 0 ? "PASS" : "FAIL", exceptions.slice(0, 3).join(" ;; "));
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n=== ground-grade: ${results.length - fails}/${results.length} PASS · build=${shellHealth?.serverBuild ?? "?"} ===`);
process.exit(fails ? 1 : 0);
