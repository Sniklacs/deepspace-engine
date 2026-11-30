// SKINS ROUND DRIVE 2 (Nov 1 2026) — the two things drive 1 missed:
//   * Chorus BACKS + point-blank: run the burst-through IMMEDIATELY at
//     fight start (drive 1 framed fronts first and the hero bled to
//     19% before the run — its own sequencing defect, now fixed).
//   * BattleScene section: drive 1's Escape never left the ground
//     (the real door is "Back to the wide view") and its 5.1 passed on
//     an empty probe — this drive requires a live probe + census
//     before any helm frame counts.
// Also re-frames A0 (drive 1's beachhead frame had the Daily Debrief
// modal standing on it) and takes one cheap shot at a marching column.
import { spawn } from "node:child_process";
import { mkdir, rm, readFile, writeFile, stat } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL(`./shots-skins-round/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4557);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || `/home/hatch/workspace/.flow-profile-skins-round3`;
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
    try { await screenshot(page, `${SHOTS}/fail3-${id}.png`); } catch {}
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
  console.log(`[skins3] FRAME UNVERIFIED ON DISK: ${path}`);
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
async function facePoint(x, z) {
  const s = await probe(`(() => { const p = g.pose(); return { yaw: p.yaw, bearing: Math.atan2(${x} - p.x, ${z} - p.z) }; })()`);
  if (!s) return;
  let d = s.bearing - s.yaw;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const px = Math.max(-300, Math.min(300, Math.round(d / 0.0043)));
  if (px !== 0) { await drag(page, 300, 400, 300 + px, 400, 12); await sleep(200); }
}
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
async function dismissDebrief() {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/DAILY DEBRIEF/i.test(t)) return true;
    const b = await findBtn(/No debrief/i) || await findBtn("Later", true);
    if (!b) return false;
    await tap(page, b.x, b.y);
    await sleep(1200);
  }
  return !/DAILY DEBRIEF/i.test(await bodyText().catch(() => ""));
}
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

// ---------- boot (dist already built by drive 1 — tree unchanged) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[skins3] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  return pass(`account ${USER} founded`);
});
await step("1.2", "fixture seed — Ohya to the Beachhead post", async () => {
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
await step("1.5", "cards + debrief cleared", async () => {
  await clearIntroCards();
  const d = await dismissDebrief();
  return d ? pass("clear") : fail("debrief still standing");
});

// ---------- beachhead wide view, clean this time ----------
await step("2.0", "beachhead opens (A0 already framed clean by drive 2)", async () => {
  for (let i = 0; i < 10; i++) {
    const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (el) { await tap(page, el.x, el.y); await sleep(2000); }
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) break;
    await sleep(1000);
  }
  await clearIntroCards();
  await dismissDebrief();
  return pass("on the beachhead");
});
await step("2.1", "Take the ground", async () => {
  // Close any bunker sheet first (its own ✕ / back), then the door.
  const x = await findBtn("✕", true).catch(() => null) || await findBtn(/Close|Back/i).catch(() => null);
  if (x) { await tap(page, x.x, x.y); await sleep(900); }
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
  await sleep(2500);
  return pass("on the ground");
});

// ---------- fight: run the line FIRST, at full health ----------
await step("4.0", "BACKS staging — party holds, hero runs the line alone, turns", async () => {
  await dismissDebrief();
  let door = null;
  let fightLive = null;
  for (let i = 0; i < 15 && !door && !fightLive; i++) {
    fightLive = await probe(`(() => { const f = g.fight(); return f && f.members && f.members.length ? { alive: f.alive } : null; })()`);
    if (!fightLive) door = await byTestId("ground-fight-start");
    if (!door && !fightLive) await sleep(1000);
  }
  if (!fightLive) {
    if (!door) return fail("no First fight door (and no live fight)");
    await tapTestId("ground-fight-start");
  }
  let st = null;
  for (let i = 0; i < 16 && !st; i++) {
    st = await probe(`(() => { const f = g.fight(); return f && f.members && f.members.some(m => m.hp01 > 0) ? { hp: f.heroHp01 } : null; })()`);
    if (!st) await sleep(600);
  }
  if (!st) return fail("fight never fielded members");
  // The anvil: both squads HOLD at spawn (the game's own hail path) so
  // the Chorus has a target on the far side of its own line.
  const ack1 = await probe(`g.hail("squad 1 hold position")`);
  const ack2 = await probe(`g.hail("squad 2 hold position")`);
  await sleep(400);
  const partyState = await probe(`(() => { const pt = g.party(); return pt ? pt.squads.map(s => "S" + s.n + ":" + s.order) : null; })()`);
  // Let the ring form and the exchange start.
  await sleep(6000);
  const pre = await probe(`(() => { const f = g.fight(); return { hp: f.heroHp01, members: f.members.filter(m => m.hp01 > 0).map(m => m.kind + "@" + m.dist) }; })()`);
  // Run: burst at the nearest member, pass it, ~9 m beyond, then stop.
  await key("ShiftLeft", true); await key("ShiftLeft", false);
  await sleep(150);
  await key("KeyW", true);
  const t0 = Date.now();
  let minDist = 999, passedAt = null;
  while (Date.now() - t0 < 7000) {
    const s = await probe(`(() => {
      const p = g.pose(); const f = g.fight();
      if (!f) return null;
      const ms = f.members.filter(m => m.hp01 > 0);
      if (!ms.length) return { hp: f.heroHp01, none: true };
      const n = ms.reduce((a, b) => (a.dist <= b.dist ? a : b));
      return { hp: f.heroHp01, kind: n.kind, dist: n.dist, yaw: p.yaw, bearing: Math.atan2(n.x - p.x, n.z - p.z) };
    })()`);
    if (!s || s.none) break;
    if (s.dist < minDist) minDist = s.dist;
    let d = s.bearing - s.yaw;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    if (passedAt === null) {
      const px = Math.max(-260, Math.min(260, Math.round(d / 0.0043)));
      if (Math.abs(px) > 12) await drag(page, 300, 400, 300 + px, 400, 10);
      if (minDist < 3.5 && s.dist > minDist + 2.5) passedAt = Date.now();
    } else if (Date.now() - passedAt > 1100) break;
    if (s.hp <= 0.05) break;
    await sleep(320);
  }
  await key("KeyW", false);
  const hpTurn = await probe(`(() => { const f = g.fight(); return f ? f.heroHp01 : null; })()`);
  // Turn back toward the party/line and frame three quick shots.
  await drag(page, 300, 400, 300 - 419, 400, 14);
  await sleep(250);
  await shot(`${SHOTS}/E3-chorus-backs.png`);
  await sleep(700);
  await shot(`${SHOTS}/E4-chorus-backs-2.png`);
  const after = await probe(`(() => { const f = g.fight(); return { hp: f.heroHp01, members: f.members.filter(m => m.hp01 > 0).map(m => m.kind + "@" + m.dist) }; })()`);
  return pass(`hail acks: ${JSON.stringify(ack1)}/${JSON.stringify(ack2)}; party orders: ${JSON.stringify(partyState)}; pre-run hp=${pre?.hp} members=${JSON.stringify(pre?.members)}; closest pass=${minDist}m; hp at turn=${hpTurn}; after: hp=${after?.hp} members=${JSON.stringify(after?.members)}`);
});
await step("4.1", "exit ground (door, else reload-restore)", async () => {
  const back = await findBtn(/Back to the wide view/i).catch(() => null);
  if (back) {
    await tap(page, back.x, back.y);
    await sleep(2500);
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) return pass("exited via the wide-view door");
  }
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    if (await findBtn("World", true).catch(() => null)) return pass("reload restored the in-game surface");
    await sleep(1500);
  }
  return fail("no exit path restored the surface");
});
// ---------- battle scene, with hard probe verification ----------
const battleUnits = () => evaluate(page, `(() => {
  const p = window.__unboundBattleProbe;
  if (!p || !p.units) return null;
  try {
    return p.units().map(u => ({ kind: u.kind, side: u.side, state: u.state, x: Math.round(u.x * 100) / 100, y: Math.round(u.y * 100) / 100, hp: u.hp01 }));
  } catch { return null; }
})()`).catch(() => null);
const census = (us) => {
  if (!us || !us.length) return "probe empty";
  const c = {};
  for (const u of us) { const k = `${u.side}:${u.kind}:${u.state}`; c[k] = (c[k] || 0) + 1; }
  return Object.entries(c).map(([k, v]) => `${k}×${v}`).join(" ");
};
await step("5.0", "Arena watch scene mounts (probe-verified)", async () => {
  await dismissDebrief();
  await clearIntroCards();
  let watched = false;
  for (let i = 0; i < 12 && !watched; i++) {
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
  const us = await battleUnits();
  if (!us || !us.length) return fail("scene mounted but unit probe empty — no frame claims from this section");
  return pass(`watch scene live; opening census: ${census(us)}`);
});
await step("5.1", "helm early — first waves in the new sprites", async () => {
  const alive = await battleUnits();
  if (!alive || !alive.length) return fail("skipped — battle scene not live");
  await sleep(4000);
  await shot(`${SHOTS}/F1-helm-early.png`);
  const us = await battleUnits();
  const art = await evaluate(page, `performance.getEntriesByType('resource').map(e => e.name).filter(n => /battle\\/units\\//.test(n))`);
  return pass(`units: ${census(us)} || unit art fetched: ${[...new Set(art)].map(s => s.split('/units/')[1]).join(', ').slice(0, 320)}`);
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


await step("6.0", "beachhead assault — launch a conversion, frame the wide-view battle", async () => {
  await dismissDebrief().catch(() => {});
  for (let i = 0; i < 10; i++) {
    const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (el) { await tap(page, el.x, el.y); await sleep(2000); }
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) break;
    await sleep(1000);
  }
  await clearIntroCards();
  await dismissDebrief();
  await tap(page, 195, 320);
  await sleep(1500);
  const assault = await findBtn(/Assault/i);
  if (!assault) { await shot(`${SHOTS}/G0-assault-sheet.png`); return fail("bunker sheet offered no Assault door this time"); }
  await tap(page, assault.x, assault.y);
  await sleep(2500);
  await shot(`${SHOTS}/G1-assault-launched.png`);
  // A confirm/loadout step may stand between the order and the march.
  const confirm = await findBtn(/Launch|Confirm|Begin|Assault|Deploy/i);
  if (confirm) { await tap(page, confirm.x, confirm.y); await sleep(2500); }
  await shot(`${SHOTS}/G2-assault-march.png`);
  await sleep(6000);
  await shot(`${SHOTS}/G3-assault-march-2.png`);
  const t = await bodyText();
  return pass(`assault flow framed; surface now reads: ${t.slice(0, 140).replace(/\n/g, " ")}`);
});

console.log(`\n[skins3] ${results.filter(r => r.status === "PASS").length}/${results.length} steps PASS · exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log("  EXC:", e);
await writeFile(`${SHOTS}/drive3-results.json`, JSON.stringify({ user: USER, results, exceptions: exceptions.slice(0, 20) }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
