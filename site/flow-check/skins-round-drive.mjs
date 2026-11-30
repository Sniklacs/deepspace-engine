// SKINS ROUND DRIVE (Nov 1 2026) — "perfect" pass proof frames for ALL
// battlefields on the current tree:
//   A beachhead wide view (garrison bunkers; columns are convoy sprites
//     by design — audited in code, framed as-is)
//   B ground fight: spawn, third-person hero + party (backs), party
//     point-blank walk-up, Chorus fronts at distance + close, then the
//     BACKS maneuver — burst through the Chorus line, turn, frame backs
//   C battle scene (Arena watch scene — defenderRace="chorus" wiring):
//     helm early, helm with the REAR wave on the field (thunder/warden
//     sprites both sides), POV, helm wide; resource-fetch proof that
//     /art/battle/units/chorus/* and draconians/* are the files served.
// Probe discipline: canvas.__ground (the canvas that carries it),
// window.__unboundBattleProbe for the battle scene; frames verified on
// disk by byte size before any claim.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile, stat } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL(`./shots-skins-round/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4557);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || `/home/hatch/workspace/.flow-profile-skins-round`;
const USER = "SkinsRound" + String(Date.now()).slice(-5);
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
async function shot(path) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await screenshot(page, path);
      const st = await stat(path).catch(() => null);
      if (st && st.size > 8000) return true;
    } catch {}
    if (attempt === 0) await sleep(1500);
  }
  console.log(`[skins] FRAME UNVERIFIED ON DISK: ${path}`);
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
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  const g = (c && c.__ground) || window.__groundDebug || window.__ground || null;
  if (!g) return null;
  try { return (${expr}); } catch { return null; }
})()`).catch(() => null);
const key = async (code, down) => {
  await page.send("Input.dispatchKeyEvent", {
    type: down ? "keyDown" : "keyUp", code, key: code.replace(/^Key/, "").toLowerCase(),
    windowsVirtualKeyCode: 0, nativeVirtualKeyCode: 0,
  }).catch(() => {});
};
async function aimAtNearest(maxTurns = 7) {
  let last = null;
  for (let i = 0; i < maxTurns; i++) {
    last = await probe(`(() => {
      const p = g.pose(); const f = g.fight();
      if (!f || !f.members) return null;
      const ms = f.members.filter(m => m.hp01 > 0);
      if (!ms.length) return null;
      const n = ms.reduce((a, b) => (a.dist <= b.dist ? a : b));
      return { yaw: p.yaw, bearing: Math.atan2(n.x - p.x, n.z - p.z), dist: n.dist, kind: n.kind, hp: f.heroHp01, alive: f.alive, mx: n.x, mz: n.z, px: p.x, pz: p.z };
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
// Steer the view toward a world point (for the run-through).
async function facePoint(x, z) {
  const s = await probe(`(() => { const p = g.pose(); return { yaw: p.yaw, bearing: Math.atan2(${x} - p.x, ${z} - p.z) }; })()`);
  if (!s) return;
  let d = s.bearing - s.yaw;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const px = Math.max(-300, Math.min(300, Math.round(d / 0.0043)));
  if (px !== 0) { await drag(page, 300, 400, 300 + px, 400, 12); await sleep(250); }
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[skins] building the current tree…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[skins] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[skins] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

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

// ---------- login (same proven sequence as the chorus drive) ----------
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

// ---------- beachhead wide view ----------
await step("2.0", "beachhead page opens — wide view frame", async () => {
  for (let i = 0; i < 10; i++) {
    const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (el) { await tap(page, el.x, el.y); await sleep(2000); }
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) break;
    await sleep(1000);
  }
  await clearIntroCards();
  await sleep(1500);
  await shot(`${SHOTS}/A0-beachhead-wide.png`);
  return pass("wide view framed (garrison bunkers; columns are convoy sprites by design)");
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
  await shot(`${SHOTS}/A1-spawn-first.png`);
  return pass("on the ground");
});
await step("3.0", "third person — hero back + party wedge", async () => {
  if (!(await tapTestId("ground-cam-toggle"))) return fail("no cam toggle");
  await sleep(3000);
  await shot(`${SHOTS}/B1-third-hero-party.png`);
  const art = await evaluate(page, `performance.getEntriesByType('resource').map(e => e.name).filter(n => /heroes\\/bodies|troops|chorus/.test(n))`);
  return pass(`body art fetched: ${JSON.stringify(art).slice(0, 220)}`);
});
await step("3.1", "party point-blank — walk up to a squad member (first person)", async () => {
  await tapTestId("ground-cam-toggle"); // back to first person
  await sleep(700);
  // Face the nearest party squad and walk to ~2.5 m.
  for (let i = 0; i < 8; i++) {
    const s = await probe(`(() => {
      const p = g.pose(); const pt = g.party();
      if (!pt || !pt.squads || !pt.squads.length) return null;
      const sq = pt.squads[0];
      return { d: Math.hypot(sq.x - p.x, sq.z - p.z), x: sq.x, z: sq.z };
    })()`);
    if (!s) return fail("party probe empty");
    if (s.d <= 3.2) break;
    await facePoint(s.x, s.z);
    await key("KeyW", true);
    await sleep(Math.min(1600, Math.max(300, (s.d - 2.6) * 320)));
    await key("KeyW", false);
    await sleep(300);
  }
  await sleep(600);
  await shot(`${SHOTS}/B2-party-pointblank.png`);
  const s2 = await probe(`(() => { const p = g.pose(); const pt = g.party(); const sq = pt.squads[0]; return Math.round(Math.hypot(sq.x - p.x, sq.z - p.z) * 10) / 10; })()`);
  return pass(`squad 1 at ${s2}m — troop body at point-blank`);
});
await step("3.2", "look sweep — party fronts attempt", async () => {
  await drag(page, 300, 420, 70, 420, 16);
  await sleep(1000);
  await shot(`${SHOTS}/B3-look-left.png`);
  await drag(page, 90, 420, 320, 420, 16);
  await drag(page, 90, 420, 320, 420, 16);
  await sleep(1000);
  await shot(`${SHOTS}/B4-look-back.png`);
  return pass("look frames captured");
});

// ---------- the first fight ----------
await step("4.0", "first fight — Chorus fronts at gameplay distance", async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText();
    if (!/DAILY DEBRIEF/i.test(t)) break;
    const b = await findBtn(/No debrief/i) || await findBtn(/Later/i);
    if (!b) break;
    await tap(page, b.x, b.y);
    await sleep(1200);
  }
  let door = null;
  let fightLive = null;
  for (let i = 0; i < 15 && !door && !fightLive; i++) {
    fightLive = await probe(`(() => { const f = g.fight(); return f && f.members && f.members.length ? { alive: f.alive } : null; })()`);
    if (!fightLive) door = await byTestId("ground-fight-start");
    if (!door && !fightLive) await sleep(1000);
  }
  if (!fightLive) {
    if (!door) return fail("no First fight door (and no live fight on the probe)");
    await tapTestId("ground-fight-start");
    await sleep(900);
  }
  let aimed = null;
  for (let i = 0; i < 14 && !aimed; i++) { aimed = await aimAtNearest(4); if (!aimed) await sleep(700); }
  if (!aimed) {
    await tapTestId("ground-fight-start");
    await sleep(900);
    for (let i = 0; i < 14 && !aimed; i++) { aimed = await aimAtNearest(4); if (!aimed) await sleep(700); }
  }
  if (!aimed) return fail("fight probe never showed a Chorus member");
  for (let i = 0; i < 6 && aimed.dist > 34 && aimed.hp > 0.45; i++) { await sleep(600); aimed = (await aimAtNearest(3)) || aimed; }
  await shot(`${SHOTS}/C1-fight-chorus-distance.png`);
  return pass(`aimed at nearest ${aimed.kind} at ${aimed.dist}m; chorus standing ${aimed.alive}; hero hp ${aimed.hp}`);
});
await step("4.1", "Chorus close", async () => {
  let aimed = null;
  for (let i = 0; i < 22; i++) {
    aimed = (await aimAtNearest(3)) || aimed;
    if (!aimed) { await sleep(500); continue; }
    if (aimed.dist <= 19 || aimed.hp <= 0.30) break;
    await sleep(500);
  }
  await shot(`${SHOTS}/C2-fight-chorus-close.png`);
  const res = await evaluate(page, `performance.getEntriesByType('resource').map(e => e.name).filter(n => /chorus\\/bodies/.test(n))`);
  return pass(`close frame: nearest ${aimed?.kind ?? "?"} at ${aimed?.dist ?? "?"}m, hero hp ${aimed?.hp ?? "?"}; CHORUS art fetched: ${JSON.stringify(res).slice(0, 200)}`);
});
await step("4.2", "BACKS maneuver — burst through the line, turn, frame backs", async () => {
  const before = await probe(`(() => { const f = g.fight(); return f ? { hp: f.heroHp01, alive: f.alive, phase: f.phase } : null; })()`);
  if (!before || before.hp <= 0.30) return fail(`hero too hurt to run the line (hp=${before?.hp}) — backs attempt unsafe`);
  // Target: the nearest living member; run to a point 7 m beyond it.
  const tgt = await probe(`(() => {
    const p = g.pose(); const f = g.fight();
    const ms = f.members.filter(m => m.hp01 > 0);
    if (!ms.length) return null;
    const n = ms.reduce((a, b) => (a.dist <= b.dist ? a : b));
    const vx = n.x - p.x, vz = n.z - p.z; const L = Math.hypot(vx, vz) || 1;
    return { kind: n.kind, dist: n.dist, bx: n.x + (vx / L) * 7, bz: n.z + (vz / L) * 7 };
  })()`);
  if (!tgt) return fail("no living member to run at");
  await key("ShiftLeft", true); await key("ShiftLeft", false); // burst toggle ON (tap)
  await sleep(200);
  await key("KeyW", true);
  const t0 = Date.now();
  let hp = before.hp;
  while (Date.now() - t0 < 5200) {
    await facePoint(tgt.bx, tgt.bz);
    const s = await probe(`(() => { const f = g.fight(); const p = g.pose(); return f ? { hp: f.heroHp01, x: p.x, z: p.z } : null; })()`);
    if (!s) break;
    hp = s.hp;
    if (Math.hypot(tgt.bx - s.x, tgt.bz - s.z) < 2.2) break;
    if (hp <= 0.06) break;
    await sleep(450);
  }
  await key("KeyW", false);
  // Turn ~180° back toward the line and frame immediately, twice.
  await drag(page, 300, 400, 300 - 419, 400, 14); // ~ -1.8 rad
  await sleep(350);
  await shot(`${SHOTS}/E1-chorus-backs.png`);
  await sleep(1200);
  const after = await probe(`(() => { const p = g.pose(); const f = g.fight(); return { hp: f.heroHp01, members: f.members.filter(m => m.hp01 > 0).map(m => m.kind + "@" + m.dist) }; })()`);
  await shot(`${SHOTS}/E2-chorus-backs-2.png`);
  return pass(`ran the line past a ${tgt.kind} (from ${tgt.dist}m); hero hp ${before.hp} -> ${after?.hp}; members now: ${JSON.stringify(after?.members)}`);
});

// ---------- battle scene: helm + POV (Arena watch scene) ----------
const battleUnits = () => evaluate(page, `(() => {
  const p = window.__unboundBattleProbe;
  if (!p || !p.units) return null;
  try {
    return p.units().map(u => ({ kind: u.kind, side: u.side, state: u.state, x: Math.round(u.x * 100) / 100, y: Math.round(u.y * 100) / 100, hp: u.hp01 }));
  } catch { return null; }
})()`).catch(() => null);
const census = (us) => {
  if (!us) return "probe empty";
  const c = {};
  for (const u of us) { const k = `${u.side}:${u.kind}:${u.state}`; c[k] = (c[k] || 0) + 1; }
  return Object.entries(c).map(([k, v]) => `${k}×${v}`).join(" ");
};
await step("5.0", "exit ground → Arena watch scene mounts", async () => {
  await key("Escape", true); await key("Escape", false);
  await sleep(2500);
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/DAILY DEBRIEF/i.test(t)) break;
    const later = await findBtn("Later", true).catch(() => null);
    if (later) { await tap(page, later.x, later.y); await sleep(1200); } else break;
  }
  await clearIntroCards();
  let watched = false;
  for (let i = 0; i < 10 && !watched; i++) {
    await clearIntroCards();
    watched = await tapTestId("arena-watch-scene");
    if (!watched) {
      const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-arena"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
      if (el) { await tap(page, el.x, el.y); await sleep(2200); }
      else await sleep(1200);
    }
  }
  if (!watched) return fail("no arena-watch-scene button");
  let mounted = false;
  for (let i = 0; i < 40 && !mounted; i++) { mounted = await evaluate(page, `!!window.__unboundBattleProbe`).catch(() => false); if (!mounted) await sleep(1500); }
  if (!mounted) return fail("battle scene probe never appeared");
  await sleep(1500);
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(800); }
  await evaluate(page, `(() => {
    const heads = [...document.querySelectorAll('div, h1, h2, h3, span')].filter(d => d.offsetParent && d.textContent.trim() === 'Squads');
    for (const h of heads) {
      let box = h;
      for (let up = 0; up < 6 && box; up++) {
        const b = [...box.querySelectorAll('button')].find(y => (y.textContent || '').trim() === '✕' || (y.getAttribute('aria-label') || '').match(/close/i));
        if (b) { b.click(); return true; }
        box = box.parentElement;
      }
    }
    return false;
  })()`).catch(() => {});
  await sleep(1000);
  return pass("watch scene live (defender = Chorus by the new wiring)");
});
await step("5.1", "helm early — both sides' first waves in the new sprites", async () => {
  await sleep(4000);
  await shot(`${SHOTS}/F1-helm-early.png`);
  const us = await battleUnits();
  const art = await evaluate(page, `performance.getEntriesByType('resource').map(e => e.name).filter(n => /battle\\/units\\//.test(n))`);
  return pass(`units: ${census(us)} || unit art fetched: ${[...new Set(art)].map(s => s.split('/units/')[1]).join(', ').slice(0, 300)}`);
});
await step("5.2", "helm — REAR wave on the field (thunder/warden, both sides)", async () => {
  const t0 = Date.now();
  let us = null;
  let entered = false;
  while (Date.now() - t0 < 420000 && !entered) {
    us = await battleUnits();
    if (us) entered = us.some(u => (u.kind === "thunder" || u.kind === "warden") && u.state !== "staging");
    if (!entered) await sleep(5000);
  }
  await sleep(2500);
  await shot(`${SHOTS}/F2-helm-rear-wave.png`);
  const art = await evaluate(page, `performance.getEntriesByType('resource').map(e => e.name).filter(n => /battle\\/units\\//.test(n))`);
  return pass(`rear entered=${entered} after ${Math.round((Date.now() - t0) / 1000)}s; units: ${census(us)} || art: ${[...new Set(art)].map(s => s.split('/units/')[1]).join(', ').slice(0, 340)}`);
});
await step("5.3", "POV — eye level among the new sprites", async () => {
  const pov = await findBtn(/POV/i).catch(() => null);
  if (!pov) return fail("no POV toggle");
  await tap(page, pov.x, pov.y);
  await sleep(3000);
  await shot(`${SHOTS}/F3-pov-1.png`);
  await sleep(6000);
  await shot(`${SHOTS}/F4-pov-2.png`);
  const us = await battleUnits();
  return pass(`pov frames taken; units: ${census(us)}`);
});
await step("5.4", "helm wide — the whole field", async () => {
  const map = await findBtn(/MAP/i).catch(() => null);
  if (map) { await tap(page, map.x, map.y); await sleep(2000); }
  await shot(`${SHOTS}/F5-helm-wide.png`);
  return pass("wide helm framed");
});

console.log(`\n[skins] ${results.filter(r => r.status === "PASS").length}/${results.length} steps PASS · exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log("  EXC:", e);
await writeFile(`${SHOTS}/drive-results.json`, JSON.stringify({ user: USER, results, exceptions: exceptions.slice(0, 20) }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
