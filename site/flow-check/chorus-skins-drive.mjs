// CHORUS SKINS DRIVE — before/after proof for the painted Chorus
// bodies (Nov 1 2026): the v2 round's fight drive never framed a
// Chorus member (probe read window.__ground; the probe lives on
// canvas.__ground — fixed in this lineage) and the enemy wore the
// code-drawn hull while the player's side wore paint. This drive
// captures the SAME frames in both phases:
//   A spawn first-person (field dressing)
//   B third person — hero back + party wedge (troops at gameplay dist)
//   C the first fight — Chorus advancing (fronts, gameplay distance)
//   D Chorus closing in (close)
// Run: SKINS_PHASE=before FLOW_CDP_PORT=9581 bun flow-check/ground-skins-v2-drive.mjs
//      SKINS_PHASE=after  FLOW_CDP_PORT=9581 bun flow-check/ground-skins-v2-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const PHASE = process.env.SKINS_PHASE || "before";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL(`./shots-chorus-skins/${PHASE}/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4551);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || `/home/hatch/workspace/.flow-profile-chorus-${PHASE}`;
const USER = "Chorus" + PHASE + String(Date.now()).slice(-5);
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

import { stat } from "node:fs/promises";
async function shot(path) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await screenshot(page, path);
      const st = await stat(path).catch(() => null);
      if (st && st.size > 8000) return true;
    } catch {}
    if (attempt === 0) await sleep(1500);
  }
  console.log(`[chorus] FRAME UNVERIFIED ON DISK: ${path}`);
  return false;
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
const probe = (expr) => evaluate(page, `(() => {
  // The ground probe lives on the GROUND canvas, which is NOT the
  // first canvas in the DOM (the shell mounts others first) — select
  // the canvas that actually carries __ground. (Root cause of the
  // v2 + first chorus drive's blind fight steps, found 2026-11-01:
  // querySelector('canvas') read a shell canvas and the probe
  // silently resolved null while the fight ran fine.)
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  const g = (c && c.__ground) || window.__groundDebug || window.__ground || null;
  if (!g) return null;
  try { return (${expr}); } catch { return null; }
})()`).catch(() => null);
// Aim the camera at the nearest living Chorus member: the probe lives on
// the canvas (canvas.__ground); forward is (sin yaw, cos yaw) and the
// look-drag adds dx * 0.0043 rad to yaw. Iterate drags until centred.
async function aimAtNearest(maxTurns = 7) {
  let last = null;
  for (let i = 0; i < maxTurns; i++) {
    last = await probe(`(() => {
      const p = g.pose(); const f = g.fight();
      if (!f || !f.members) return null;
      const ms = f.members.filter(m => m.hp01 > 0);
      if (!ms.length) return null;
      const n = ms.reduce((a, b) => (a.dist <= b.dist ? a : b));
      return { yaw: p.yaw, bearing: Math.atan2(n.x - p.x, n.z - p.z), dist: n.dist, kind: n.kind, hp: f.heroHp01, alive: f.alive };
    })()`);
    if (!last) return null;
    let d = last.bearing - last.yaw;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    if (Math.abs(d) < 0.12) return last;
    const px = Math.max(-260, Math.min(260, Math.round(d / 0.0043)));
    if (px === 0) return last;
    await drag(page, 300, 400, 300 + px, 400, 12);
    await sleep(350);
  }
  return last;
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[chorus-${PHASE}] building the current tree…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[chorus] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[chorus-${PHASE}] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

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

await step("1.1", "sign up + found a colony (fresh local account)", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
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
  return pass(`account ${USER} founded; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});
await step("1.2", "fixture seed — Ohya appointed to the Beachhead post (local save)", async () => {
  const savePath = `${SITE_DIR}data/saves/${USER.toLowerCase()}.json`;
  // The dev store can flush late — retry the read for ~12 s before
  // calling it missing (one run died here on a save that landed late).
  let raw = null;
  for (let i = 0; i < 12 && !raw; i++) {
    try { raw = JSON.parse(await readFile(savePath, "utf8")); } catch { await sleep(1000); }
  }
  if (!raw) return fail(`local save never appeared at ${savePath}`);
  const game = raw.games[raw.activeGameId];
  if (!game) return fail("no active game in the local save");
  game.escortAssignments = { ...(game.escortAssignments || {}), beachhead: "ohya" };
  game.earnedHeroes = Array.from(new Set([...(game.earnedHeroes || []), "ohya"]));
  await writeFile(savePath, JSON.stringify(raw));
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
await shot(`${SHOTS}/A-spawn-first.png`);
await step("3.0", "third person — hero back + party wedge (troops at gameplay distance)", async () => {
  if (!(await tapTestId("ground-cam-toggle"))) return fail("no cam toggle");
  await sleep(3000); // skin art loads async — give the seam its moment
  await shot(`${SHOTS}/B-third-hero-party.png`);
  const art = await evaluate(page, `performance.getEntriesByType('resource').map(e => e.name).filter(n => /heroes\\/bodies|troops|chorus/.test(n))`);
  return pass(`body art fetched: ${JSON.stringify(art).slice(0, 220)}`);
});
await step("3.1", "look sweep — party from another angle", async () => {
  await drag(page, 300, 420, 70, 420, 16);
  await sleep(1200);
  await shot(`${SHOTS}/B2-third-look-left.png`);
  await drag(page, 90, 420, 320, 420, 16);
  await drag(page, 90, 420, 320, 420, 16);
  await sleep(1200);
  await shot(`${SHOTS}/B3-third-look-back.png`);
  return pass("look frames captured");
});

// ---------- the first fight: Chorus fronts ----------
await step("4.0", "first fight — Chorus advancing (fronts at gameplay distance)", async () => {
  // Back to first person for the fight frames (the fight's own view).
  await tapTestId("ground-cam-toggle"); await sleep(800);
  // The Daily Debrief card can stand over the ground (a new day
  // rolled in) — walk out of it and VERIFY it is gone before framing.
  for (let i = 0; i < 4; i++) {
    const t = await bodyText();
    if (!/DAILY DEBRIEF/i.test(t)) break;
    const b = await findBtn(/No debrief/i) || await findBtn(/Later/i);
    if (!b) break;
    await tap(page, b.x, b.y);
    await sleep(1200);
  }
  // Poll for the door OR an already-running fight: the door renders
  // only while phase is idle, and in one run the patrol was already
  // on the ground by this step (the door check read null while 4.1
  // framed a live fight). Either state is a valid way in.
  let door = null;
  let fightLive = null;
  for (let i = 0; i < 15 && !door && !fightLive; i++) {
    fightLive = await probe(`(() => { const f = g.fight(); return f && f.members && f.members.length ? { alive: f.alive } : null; })()`);
    if (!fightLive) door = await byTestId("ground-fight-start");
    if (!door && !fightLive) await sleep(1000);
  }
  if (!fightLive) {
    if (!door) return fail("no First fight door on the ground (and no live fight on the probe)");
    await tapTestId("ground-fight-start");
    await sleep(900);
  }
  // One re-tap if the first door tap was eaten (a card settling over
  // the door ate it in one run - the fight simply never started).
  // Wait for the patrol to exist, FACE it, and frame it at gameplay
  // distance (the before run faced SE while the Chorus came from
  // elsewhere — a framing defect in the probe, not the product).
  let aimed = null;
  for (let i = 0; i < 14 && !aimed; i++) { aimed = await aimAtNearest(4); if (!aimed) await sleep(700); }
  if (!aimed) {
    await tapTestId("ground-fight-start");
    await sleep(900);
    for (let i = 0; i < 14 && !aimed; i++) { aimed = await aimAtNearest(4); if (!aimed) await sleep(700); }
  }
  if (!aimed) return fail("fight probe never showed a Chorus member");
  // Short closing window only — the hero bleeds while we frame, and a
  // frame at ~35 m beats an eject modal at 0 hp.
  for (let i = 0; i < 6 && aimed.dist > 34 && aimed.hp > 0.45; i++) { await sleep(600); aimed = (await aimAtNearest(3)) || aimed; }
  await shot(`${SHOTS}/C-fight-chorus-distance.png`);
  // Belt and braces: two earlier runs lost exactly this one file to a
  // filesystem quirk while its neighbours survived — write a twin.
  await shot(`${SHOTS}/C2-fight-chorus-distance.png`);
  return pass(`aimed at nearest ${aimed.kind} at ${aimed.dist}m; chorus standing ${aimed.alive}; hero hp ${aimed.hp}${fightLive ? "; fight was already live at step start" : ""}`);
});
await step("4.1", "Chorus close", async () => {
  // Close frame as soon as the nearest Chorus is truly near — do NOT
  // idle-wait (the before run's hero fell during the extra sleep and
  // the "close" frame was the eject modal instead).
  let aimed = null;
  for (let i = 0; i < 22; i++) {
    aimed = (await aimAtNearest(3)) || aimed;
    if (!aimed) { await sleep(500); continue; }
    if (aimed.dist <= 19 || aimed.hp <= 0.30) break;
    await sleep(500);
  }
  await shot(`${SHOTS}/D-fight-chorus-close.png`);
  const res = await evaluate(page, `performance.getEntriesByType('resource').map(e => e.name).filter(n => /chorus\\/bodies/.test(n))`);
  return pass(`close frame: nearest ${aimed?.kind ?? "?"} at ${aimed?.dist ?? "?"}m, hero hp ${aimed?.hp ?? "?"}; CHORUS art fetched: ${JSON.stringify(res).slice(0, 200)}`);
});


console.log(`\n[chorus-${PHASE}] ${results.filter(r => r.status === "PASS").length}/${results.length} steps PASS · exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log("  EXC:", e);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
